import { User } from 'firebase/auth';
import { LogIn, LogOut, PenTool, Sparkles } from 'lucide-react';

interface NavbarProps {
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
  onNewPostClick: () => void;
  activeTab: 'posts' | 'api-explorer';
  setActiveTab: (tab: 'posts' | 'api-explorer') => void;
}

export default function Navbar({
  user,
  onLogin,
  onLogout,
  onNewPostClick,
  activeTab,
  setActiveTab,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-black/60 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('posts')}>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white shadow-lg shadow-indigo-500/10">
            <PenTool className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-sans text-lg font-bold tracking-tight text-white">
              DevVerse <span className="text-indigo-400 font-medium text-xs bg-white/5 px-2 py-0.5 rounded-full ml-1 border border-white/10">Full-Stack</span>
            </h1>
            <p className="font-mono text-[10px] text-slate-400 leading-none">REST API & Firestore</p>
          </div>
        </div>

        {/* Tab Navigation */}
        <nav className="hidden md:flex space-x-1">
          <button
            onClick={() => setActiveTab('posts')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'posts'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            Blog Articles
          </button>
          <button
            onClick={() => setActiveTab('api-explorer')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'api-explorer'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
            <span>REST API Explorer</span>
          </button>
        </nav>

        {/* Action Buttons & Auth */}
        <div className="flex items-center space-x-3">
          {activeTab === 'posts' && user && (
            <button
              onClick={onNewPostClick}
              className="flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-medium px-4 py-2 rounded-lg shadow-lg shadow-indigo-600/20 transition-all duration-200 transform hover:-translate-y-0.5"
            >
              <PenTool className="h-4 w-4" />
              <span className="hidden sm:inline">Write Article</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center space-x-2 border-l border-white/10 pl-3">
              <div className="flex items-center space-x-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User Avatar'}
                    className="h-8 w-8 rounded-full border border-white/20 shadow-sm"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-indigo-400 border border-white/10">
                    {user.displayName ? user.displayName[0].toUpperCase() : 'U'}
                  </div>
                )}
                <div className="hidden lg:block text-left">
                  <p className="text-xs font-semibold text-white leading-tight">
                    {user.displayName || 'Developer'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono leading-none truncate max-w-[120px]">
                    {user.email}
                  </p>
                </div>
              </div>

              <button
                onClick={onLogout}
                title="Log Out"
                className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition-colors duration-150"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onLogin}
              className="flex items-center space-x-2 border border-white/10 hover:border-white/20 hover:bg-white/5 text-slate-300 text-xs sm:text-sm font-medium px-4 py-2 rounded-lg transition-all duration-150"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Tab bar */}
      <div className="flex md:hidden border-t border-white/5 bg-black/40 px-4 py-1.5 justify-around">
        <button
          onClick={() => setActiveTab('posts')}
          className={`flex-1 text-center py-1 text-xs font-semibold rounded-md ${
            activeTab === 'posts' ? 'text-indigo-400 bg-white/5' : 'text-slate-400'
          }`}
        >
          Articles
        </button>
        <button
          onClick={() => setActiveTab('api-explorer')}
          className={`flex-1 flex items-center justify-center space-x-1 py-1 text-xs font-semibold rounded-md ${
            activeTab === 'api-explorer' ? 'text-indigo-400 bg-white/5' : 'text-slate-400'
          }`}
        >
          <Sparkles className="h-3 w-3 text-indigo-400" />
          <span>API Explorer</span>
        </button>
      </div>
    </header>
  );
}
