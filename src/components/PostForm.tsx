import { useState, useEffect, FormEvent } from 'react';
import { Post } from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { PenTool, Check, X, AlertCircle } from 'lucide-react';

interface PostFormProps {
  user: User;
  postToEdit?: Post | null;
  onSuccess: (newPost?: Post) => void;
  onCancel: () => void;
}

export default function PostForm({
  user,
  postToEdit,
  onSuccess,
  onCancel,
}: PostFormProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (postToEdit) {
      setTitle(postToEdit.title);
      setContent(postToEdit.content);
    } else {
      setTitle('');
      setContent('');
    }
    setError(null);
  }, [postToEdit]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    // Frontend validations to save bandwidth and matches Security Rules
    if (!title.trim() || title.length > 100) {
      setError('Title must be between 1 and 100 characters.');
      return;
    }

    if (!content.trim() || content.length > 10000) {
      setError('Content must be between 1 and 10,000 characters.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (postToEdit) {
        // Edit mode (Update)
        const postPath = `posts/${postToEdit.id}`;
        const ref = doc(db, 'posts', postToEdit.id);
        const updatePayload = {
          title: title.trim(),
          content: content.trim(),
          updatedAt: serverTimestamp(),
        };

        await updateDoc(ref, updatePayload);
        onSuccess({
          ...postToEdit,
          title: title.trim(),
          content: content.trim(),
        });
      } else {
        // Create mode
        const postsPath = 'posts';
        const newPostPayload = {
          title: title.trim(),
          content: content.trim(),
          authorId: user.uid,
          authorName: user.displayName || 'Anonymous Developer',
          authorEmail: user.email || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          likesCount: 0,
        };

        const docRef = await addDoc(collection(db, postsPath), newPostPayload);
        onSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-[#0d0d0d] border border-white/10 rounded-xl shadow-lg p-6 sm:p-8 animate-fade-in">
      <div className="flex items-center space-x-2.5 border-b border-white/10 pb-4 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400">
          <PenTool className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-white">
            {postToEdit ? 'Refactor Article' : 'Draft New Article'}
          </h2>
          <p className="text-xs text-slate-400 font-sans">
            {postToEdit ? 'Publish content amendments to the blog feed.' : 'Share tech notes, tips, and tutorials.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="flex items-start space-x-2 bg-rose-950/20 border border-rose-500/20 text-rose-200 text-xs p-4 rounded-lg">
            <AlertCircle className="h-4.5 w-4.5 text-rose-400 shrink-0 mt-0.5" />
            <div className="break-all leading-normal">
              <p className="font-semibold">Operation Failed</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Title Input */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-400 font-semibold">
            <label htmlFor="post-title">Article Title</label>
            <span className={title.length > 100 ? 'text-rose-400' : ''}>
              {title.length}/100
            </span>
          </div>
          <input
            id="post-title"
            type="text"
            required
            maxLength={100}
            placeholder="e.g. Mastering Firestore Rules in Full-Stack Apps"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSubmitting}
            className="w-full text-sm sm:text-base px-3.5 py-2.5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-white/5 focus:bg-white/10 text-white placeholder-slate-600 transition-all"
          />
        </div>

        {/* Content Body Input */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-400 font-semibold">
            <label htmlFor="post-content">Markdown Body Content</label>
            <span className={content.length > 10000 ? 'text-rose-400' : ''}>
              {content.length}/10000
            </span>
          </div>
          <textarea
            id="post-content"
            required
            maxLength={10000}
            rows={10}
            placeholder="Write your article body here... supports plain text or markdown..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={isSubmitting}
            className="w-full text-sm sm:text-base p-3.5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-white/5 focus:bg-white/10 text-white placeholder-slate-600 transition-all font-sans min-h-[250px]"
          />
        </div>

        {/* Action Controls */}
        <div className="flex justify-end items-center space-x-3 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="flex items-center space-x-1.5 border border-white/10 hover:bg-white/5 text-slate-300 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>Cancel</span>
          </button>
          
          <button
            type="submit"
            disabled={isSubmitting || !title.trim() || !content.trim()}
            className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-lg shadow-sm shadow-indigo-950/20 transition-all cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>{isSubmitting ? 'Publishing...' : postToEdit ? 'Save Changes' : 'Publish Article'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
