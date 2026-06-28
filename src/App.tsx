import { useState, useEffect, MouseEvent } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  doc, 
  setDoc, 
  getDoc, 
  deleteDoc, 
  updateDoc, 
  serverTimestamp,
  getDocs
} from 'firebase/firestore';
import { 
  auth, 
  db, 
  loginWithGoogle, 
  logout, 
  handleFirestoreError, 
  OperationType 
} from './firebase';
import { Post } from './types';

// Import Custom Modular Components
import Navbar from './components/Navbar';
import PostCard from './components/PostCard';
import PostDetail from './components/PostDetail';
import PostForm from './components/PostForm';
import ApiExplorer from './components/ApiExplorer';

// Import Icons
import { Search, Sparkles, BookOpen, PenTool, X, AlertCircle, ShieldCheck } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [commentsCount, setCommentsCount] = useState<Record<string, number>>({});
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [postToEdit, setPostToEdit] = useState<Post | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [likedPosts, setLikedPosts] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'posts' | 'api-explorer'>('posts');
  const [isLoginPromptOpen, setIsLoginPromptOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Show status toasts
  const triggerToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // 1. Authenticate user state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        // Enforce verified user schema registration on boot
        const userRef = doc(db, 'users', currentUser.uid);
        try {
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              displayName: currentUser.displayName || 'Developer',
              email: currentUser.email || '',
              photoURL: currentUser.photoURL || '',
              createdAt: serverTimestamp(),
            });
            triggerToast(`Welcome to DevVerse, ${currentUser.displayName}!`);
          }
        } catch (error) {
          console.error('User registration error:', error);
        }

        // Load liked posts from localStorage
        const loadedLikes: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(`liked_${currentUser.uid}_`)) {
            const postId = key.replace(`liked_${currentUser.uid}_`, '');
            loadedLikes.push(postId);
          }
        }
        setLikedPosts(loadedLikes);
      } else {
        setLikedPosts([]);
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Real-time subscription to Posts collection
  useEffect(() => {
    const postsQuery = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        const postsList: Post[] = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          postsList.push({
            id: doc.id,
            title: data.title,
            content: data.content,
            authorId: data.authorId,
            authorName: data.authorName,
            authorEmail: data.authorEmail,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            likesCount: data.likesCount || 0,
          });
        });
        setPosts(postsList);

        // Fetch comments counts for loaded posts
        postsList.forEach(async (post) => {
          try {
            const commentsSnap = await getDocs(collection(db, `posts/${post.id}/comments`));
            setCommentsCount(prev => ({
              ...prev,
              [post.id]: commentsSnap.size,
            }));
          } catch (e) {
            console.error('Failed to load comments count for post:', post.id);
          }
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'posts');
      }
    );

    return () => unsubscribe();
  }, []);

  // Sync selected post to update in real-time when underlying post list updates (e.g. likes counter)
  useEffect(() => {
    if (selectedPost) {
      const updated = posts.find(p => p.id === selectedPost.id);
      if (updated) {
        setSelectedPost(updated);
      }
    }
  }, [posts, selectedPost?.id]);

  const handleLogin = async () => {
    try {
      await loginWithGoogle();
      setIsLoginPromptOpen(false);
    } catch (error) {
      triggerToast('Google login was interrupted or rejected.', 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setSelectedPost(null);
      setIsFormOpen(false);
      setActiveTab('posts');
      triggerToast('Logged out successfully.');
    } catch (error) {
      console.error(error);
    }
  };

  const handlePostLike = async (post: Post, e: MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      setIsLoginPromptOpen(true);
      return;
    }

    const userLikesKey = `liked_${user.uid}_${post.id}`;
    const isAlreadyLiked = localStorage.getItem(userLikesKey) === 'true';

    try {
      const postRef = doc(db, 'posts', post.id);
      const newLikesCount = isAlreadyLiked ? Math.max(0, post.likesCount - 1) : post.likesCount + 1;

      await updateDoc(postRef, {
        likesCount: newLikesCount,
      });

      if (isAlreadyLiked) {
        localStorage.removeItem(userLikesKey);
        setLikedPosts(prev => prev.filter(id => id !== post.id));
      } else {
        localStorage.setItem(userLikesKey, 'true');
        setLikedPosts(prev => [...prev, post.id]);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const handlePostDelete = async (postId: string, e: MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (!window.confirm('Are you sure you want to delete this post? This will permanently remove its contents.')) return;

    try {
      // Delete comments subcollection first to avoid orphaned comment blocks
      const commentsColRef = collection(db, `posts/${postId}/comments`);
      const commentsSnap = await getDocs(commentsColRef);
      const deletePromises = commentsSnap.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);

      // Delete main post
      await deleteDoc(doc(db, 'posts', postId));
      
      if (selectedPost?.id === postId) {
        setSelectedPost(null);
      }
      triggerToast('Article and associated comments deleted successfully.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
    }
  };

  const handlePostEdit = (post: Post, e: MouseEvent) => {
    e.stopPropagation();
    setPostToEdit(post);
    setIsFormOpen(true);
  };

  const handleFormSuccess = (updatedPost?: Post) => {
    setIsFormOpen(false);
    setPostToEdit(null);
    if (updatedPost && selectedPost?.id === updatedPost.id) {
      setSelectedPost(updatedPost);
    }
    triggerToast('Article successfully published!');
  };

  // Client-side quick search filters on title/content
  const filteredPosts = posts.filter(post => 
    post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    post.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
    post.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-slate-300 flex flex-col font-sans selection:bg-indigo-950 selection:text-indigo-200">
      
      {/* 1. Global Navigation Bar */}
      <Navbar 
        user={user}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onNewPostClick={() => {
          setPostToEdit(null);
          setIsFormOpen(true);
        }}
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedPost(null);
        }}
      />

      {/* Main Content Stage */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Floating Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-lg shadow-xl animate-fade-in border border-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>{toastMessage.text}</span>
          </div>
        )}

        {/* Tab 1: Blog Articles & Feeds */}
        {activeTab === 'posts' && (
          <div className="space-y-8">
            
            {/* If no post is currently opened, display search header and grid feeds */}
            {!selectedPost && !isFormOpen && (
              <>
                {/* Hero section */}
                <div className="text-center py-6 max-w-2xl mx-auto space-y-3 animate-fade-in">
                  <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                    Developer Notes & Insights
                  </h2>
                  <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                    A secure, full-stack blogging playground powered by Node.js, Express APIs, and Google Cloud Firestore.
                  </p>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-col sm:flex-row gap-3 items-center max-w-xl mx-auto animate-fade-in">
                  <div className="relative w-full">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search articles by title, tags, or author..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm border border-white/10 bg-white/5 text-white placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-sm transition-all"
                    />
                    {searchQuery && (
                      <button 
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 hover:bg-white/10 rounded-md text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Posts Feed Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                  {filteredPosts.length > 0 ? (
                    filteredPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        user={user}
                        commentsCount={commentsCount[post.id] || 0}
                        onPostSelect={() => setSelectedPost(post)}
                        onPostEdit={handlePostEdit}
                        onPostDelete={handlePostDelete}
                        onPostLike={handlePostLike}
                        isLikedByUser={user ? likedPosts.includes(post.id) : false}
                      />
                    ))
                  ) : (
                    <div className="col-span-full py-16 text-center space-y-3 bg-white/5 rounded-xl border border-white/10">
                      <BookOpen className="h-10 w-10 text-slate-500 mx-auto" />
                      <h3 className="text-base font-semibold text-white">No Articles Found</h3>
                      <p className="text-xs text-slate-400 max-w-xs mx-auto leading-normal">
                        {searchQuery 
                          ? `No articles matched your filter: "${searchQuery}". Try editing the keyword search.`
                          : "The blog database is currently empty. Sign in using Google to draft the very first tech note!"
                        }
                      </p>
                      {!user && !searchQuery && (
                        <button
                          onClick={handleLogin}
                          className="mt-3 inline-flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm"
                        >
                          <span>Sign In to Start Writing</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Display full expanded Post detail view */}
            {selectedPost && !isFormOpen && (
              <PostDetail
                post={selectedPost}
                user={user}
                onBack={() => setSelectedPost(null)}
                onPostLike={handlePostLike}
                isLikedByUser={user ? likedPosts.includes(selectedPost.id) : false}
                onLoginPrompt={() => setIsLoginPromptOpen(true)}
              />
            )}

            {/* Display Draft Form Overlay */}
            {isFormOpen && user && (
              <PostForm
                user={user}
                postToEdit={postToEdit}
                onSuccess={handleFormSuccess}
                onCancel={() => {
                  setIsFormOpen(false);
                  setPostToEdit(null);
                }}
              />
            )}
          </div>
        )}

        {/* Tab 2: REST API Sandbox Workspace */}
        {activeTab === 'api-explorer' && (
          <div className="space-y-6 animate-fade-in">
            <div className="border-b border-white/10 pb-4">
              <h2 className="text-2xl font-extrabold text-white tracking-tight">REST API sandbox</h2>
              <p className="text-sm text-slate-400 leading-relaxed mt-1">
                Explore the standard REST backend endpoints. Send operations and observe real-time database outputs directly inside the web developer console.
              </p>
            </div>
            <ApiExplorer />
          </div>
        )}

      </main>

      {/* Footer Details */}
      <footer className="bg-black/40 border-t border-white/10 py-6 mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center space-y-1.5 text-xs text-slate-500 font-mono">
          <p>DevVerse Blog Platform &bull; REST API Server running on port 3000</p>
          <p>Powered securely by Firebase Authentication & Google Cloud Firestore</p>
        </div>
      </footer>

      {/* Authentication Gateway Modal */}
      {isLoginPromptOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0d0d0d] rounded-2xl border border-white/10 shadow-2xl max-w-md w-full p-6 space-y-5 animate-fade-in">
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
                <PenTool className="h-5 w-5" />
              </div>
              <button 
                onClick={() => setIsLoginPromptOpen(false)}
                className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">Sign In to Continue</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                You must sign in to write articles, edit existing posts, toggle likes, or post comments. Logging in establishes a secure Firebase Auth ID session.
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={handleLogin}
                className="w-full flex items-center justify-center space-x-2.5 bg-indigo-600 hover:bg-indigo-50 text-white font-semibold text-sm py-2.5 rounded-xl shadow-md shadow-indigo-950/20 transition-all duration-150"
              >
                <span>Sign In with Google Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
