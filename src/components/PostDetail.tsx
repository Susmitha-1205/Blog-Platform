import { useState, useEffect, MouseEvent, FormEvent } from 'react';
import { Post, Comment } from '../types';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, addDoc, query, orderBy, deleteDoc, doc, serverTimestamp, getDocs } from 'firebase/firestore';
import { Calendar, User as UserIcon, Heart, Send, Trash2, ArrowLeft, MessageCircle } from 'lucide-react';

interface PostDetailProps {
  post: Post;
  user: User | null;
  onBack: () => void;
  onPostLike: (post: Post, e: MouseEvent) => void;
  isLikedByUser: boolean;
  onLoginPrompt: () => void;
}

export default function PostDetail({
  post,
  user,
  onBack,
  onPostLike,
  isLikedByUser,
  onLoginPrompt,
}: PostDetailProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load comments in real-time using Firestore snapshot subscriptions
  useEffect(() => {
    const commentsPath = `posts/${post.id}/comments`;
    const commentsQuery = query(
      collection(db, commentsPath),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(
      commentsQuery,
      (snapshot) => {
        const list: Comment[] = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          list.push({
            id: doc.id,
            postId: data.postId,
            content: data.content,
            authorId: data.authorId,
            authorName: data.authorName,
            authorEmail: data.authorEmail,
            createdAt: data.createdAt,
          });
        });
        setComments(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, commentsPath);
      }
    );

    return () => unsubscribe();
  }, [post.id]);

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    if (!user) {
      onLoginPrompt();
      return;
    }

    setIsSubmitting(true);
    const commentsPath = `posts/${post.id}/comments`;

    try {
      const commentPayload = {
        postId: post.id,
        content: commentText.trim(),
        authorId: user.uid,
        authorName: user.displayName || 'Anonymous',
        authorEmail: user.email || '',
        createdAt: serverTimestamp(),
      };

      await addDoc(collection(db, commentsPath), commentPayload);
      setCommentText('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, commentsPath);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;

    const commentPath = `posts/${post.id}/comments/${commentId}`;
    try {
      await deleteDoc(doc(db, `posts/${post.id}/comments`, commentId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, commentPath);
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 animate-fade-in">
      {/* Navigation */}
      <button
        onClick={onBack}
        className="flex items-center space-x-2 text-sm text-slate-400 hover:text-indigo-400 transition-colors duration-150 py-1"
      >
        <ArrowLeft className="h-4 w-4" />
        <span className="font-medium">Back to Articles</span>
      </button>

      {/* Main Post Content */}
      <article className="bg-white/5 border border-white/10 rounded-xl shadow-md p-6 sm:p-8 space-y-6">
        {/* Title */}
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
          {post.title}
        </h1>

        {/* Metadata */}
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-400 border-b border-white/10 pb-4">
          <div className="flex items-center space-x-1.5">
            <Calendar className="h-4 w-4 text-slate-500" />
            <span>{formatDate(post.createdAt)}</span>
          </div>
          <span className="hidden sm:inline h-1 w-1 rounded-full bg-white/10" />
          <div className="flex items-center space-x-1.5">
            <UserIcon className="h-4 w-4 text-slate-500" />
            <span className="font-semibold text-slate-200">{post.authorName}</span>
            <span className="text-slate-500 font-mono text-[10px] sm:text-xs">({post.authorEmail})</span>
          </div>
        </div>

        {/* Body content */}
        <div className="prose prose-invert max-w-none text-slate-300 leading-relaxed font-sans text-sm sm:text-base break-words whitespace-pre-wrap">
          {post.content}
        </div>

        {/* Interaction stats */}
        <div className="flex items-center space-x-3 pt-6 border-t border-white/10">
          <button
            onClick={(e) => onPostLike(post, e)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-all duration-150 border ${
              isLikedByUser
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-400 font-bold'
                : 'border-white/10 text-slate-300 hover:text-rose-400 hover:bg-white/5'
            }`}
          >
            <Heart className={`h-4.5 w-4.5 ${isLikedByUser ? 'fill-current text-rose-400' : ''}`} />
            <span>{isLikedByUser ? 'Liked' : 'Like'} ({post.likesCount})</span>
          </button>
        </div>
      </article>

      {/* Comments Section */}
      <section className="bg-white/5 border border-white/10 rounded-xl shadow-md p-6 space-y-6">
        <div className="flex items-center space-x-2 border-b border-white/10 pb-3">
          <MessageCircle className="h-5 w-5 text-indigo-400" />
          <h2 className="text-base font-bold text-white">
            Discussion ({comments.length})
          </h2>
        </div>

        {/* Create Comment Form */}
        <form onSubmit={handleAddComment} className="flex flex-col space-y-3">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400">
                <span>Commenting as:</span>
                <span className="text-indigo-400">{user.displayName || user.email}</span>
              </div>
              <div className="relative">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share your thoughts on this article..."
                  rows={3}
                  className="w-full text-sm p-3 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-black/40 text-white placeholder-slate-600 shadow-inner"
                  required
                />
                <div className="absolute bottom-2.5 right-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting || !commentText.trim()}
                    className="flex items-center space-x-1 bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow transition-all duration-150"
                  >
                    <Send className="h-3 w-3" />
                    <span>{isSubmitting ? 'Posting...' : 'Comment'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-indigo-950/20 border border-indigo-500/10 rounded-lg p-4 text-center space-y-2">
              <p className="text-xs text-indigo-300 font-medium">Want to join the discussion?</p>
              <button
                type="button"
                onClick={onLoginPrompt}
                className="inline-flex items-center space-x-2 text-xs bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1.5 rounded-lg shadow transition-colors"
              >
                <span>Sign In with Google to Comment</span>
              </button>
            </div>
          )}
        </form>

        {/* Comment Thread */}
        <div className="space-y-4 pt-2">
          {comments.length > 0 ? (
            comments.map((comment) => {
              const isCommentAuthor = user && comment.authorId === user.uid;
              const isPostAuthor = user && post.authorId === user.uid;
              const canDelete = isCommentAuthor || isPostAuthor;

              return (
                <div
                  key={comment.id}
                  className="flex items-start justify-between bg-black/30 border border-white/5 rounded-lg p-4 shadow-sm"
                >
                  <div className="space-y-1.5 flex-1 pr-4">
                    {/* Commenter info */}
                    <div className="flex items-center flex-wrap gap-x-2 text-xs">
                      <span className="font-bold text-white">
                        {comment.authorName}
                      </span>
                      {comment.authorId === post.authorId && (
                        <span className="text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded">
                          Author
                        </span>
                      )}
                      <span className="text-slate-500 font-mono text-[10px]">
                        {formatDate(comment.createdAt)}
                      </span>
                    </div>

                    {/* Comment text */}
                    <p className="text-xs sm:text-sm text-slate-300 break-all leading-normal">
                      {comment.content}
                    </p>
                  </div>

                  {/* Delete Comment */}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(comment.id)}
                      title="Delete Comment"
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-white/5 rounded-lg transition-colors duration-150 self-start"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="text-center py-6 text-slate-500">
              <p className="text-xs font-mono">No comments yet. Start the conversation!</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
