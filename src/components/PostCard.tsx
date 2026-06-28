import { Post } from '../types';
import { User } from 'firebase/auth';
import { MouseEvent } from 'react';
import { Heart, MessageSquare, Edit2, Trash2, Calendar, User as UserIcon } from 'lucide-react';

interface PostCardProps {
  key?: string;
  post: Post;
  user: User | null;
  commentsCount: number;
  onPostSelect: (postId: string) => void;
  onPostEdit: (post: Post, e: MouseEvent) => void;
  onPostDelete: (postId: string, e: MouseEvent) => void;
  onPostLike: (post: Post, e: MouseEvent) => void;
  isLikedByUser: boolean;
}

export default function PostCard({
  post,
  user,
  commentsCount,
  onPostSelect,
  onPostEdit,
  onPostDelete,
  onPostLike,
  isLikedByUser,
}: PostCardProps) {
  const isAuthor = user && post.authorId === user.uid;

  const formatDate = (timestamp: any) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Extract brief snippet for body previews
  const getSnippet = (text: string) => {
    if (!text) return '';
    return text.length > 160 ? `${text.substring(0, 160)}...` : text;
  };

  return (
    <article 
      onClick={() => onPostSelect(post.id)}
      className="group relative flex flex-col items-start justify-between bg-white/5 rounded-xl border border-white/10 p-6 shadow-md hover:bg-white/8 hover:border-white/20 hover:shadow-lg transition-all duration-200 cursor-pointer"
    >
      {/* Meta Bar */}
      <div className="flex items-center gap-x-3 text-xs text-slate-400 mb-4">
        <div className="flex items-center gap-x-1.5">
          <Calendar className="h-3.5 w-3.5 text-slate-500" />
          <time dateTime={post.createdAt?.toDate ? post.createdAt.toDate().toISOString() : (post.createdAt ? new Date(post.createdAt as any).toISOString() : new Date().toISOString())}>
            {formatDate(post.createdAt)}
          </time>
        </div>
        <span className="h-1 w-1 rounded-full bg-white/20" />
        <div className="flex items-center gap-x-1">
          <UserIcon className="h-3.5 w-3.5 text-slate-500" />
          <span className="font-medium text-slate-300 truncate max-w-[120px]">
            {post.authorName}
          </span>
        </div>
      </div>

      {/* Main Content Info */}
      <div className="flex-1 w-full">
        <h3 className="font-sans text-base sm:text-lg font-bold leading-6 text-white group-hover:text-indigo-400 transition-colors duration-150 tracking-tight">
          {post.title}
        </h3>
        <p className="mt-3.5 text-xs sm:text-sm leading-6 text-slate-400 font-sans break-words whitespace-pre-wrap">
          {getSnippet(post.content)}
        </p>
      </div>

      {/* Footer / Interaction Controls */}
      <div className="mt-6 flex w-full items-center justify-between border-t border-white/10 pt-4 text-xs">
        <div className="flex items-center space-x-4">
          {/* Likes Button */}
          <button
            onClick={(e) => onPostLike(post, e)}
            className={`flex items-center space-x-1.5 py-1 px-2.5 rounded-lg transition-all duration-150 ${
              isLikedByUser 
                ? 'bg-rose-500/10 text-rose-400 font-semibold' 
                : 'text-slate-400 hover:text-rose-400 hover:bg-white/5'
            }`}
          >
            <Heart className={`h-4 w-4 ${isLikedByUser ? 'fill-current text-rose-400' : ''}`} />
            <span>{post.likesCount}</span>
          </button>

          {/* Comments Count Indicator */}
          <div className="flex items-center space-x-1.5 text-slate-400 py-1 px-2">
            <MessageSquare className="h-4 w-4 text-slate-500" />
            <span>{commentsCount} {commentsCount === 1 ? 'comment' : 'comments'}</span>
          </div>
        </div>

        {/* Creator Controls (Edit/Delete) */}
        {isAuthor && (
          <div className="flex items-center space-x-1">
            <button
              onClick={(e) => onPostEdit(post, e)}
              title="Edit Post"
              className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-white/5 rounded-lg transition-colors duration-150"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => onPostDelete(post.id, e)}
              title="Delete Post"
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-white/5 rounded-lg transition-colors duration-150"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
