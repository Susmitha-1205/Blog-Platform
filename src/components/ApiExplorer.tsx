import { useState, useEffect } from 'react';
import { auth } from '../firebase';
import { Code, Terminal, Play, CheckCircle, AlertTriangle, HelpCircle } from 'lucide-react';

interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  description: string;
  params?: string;
  requestBody?: string;
  authRequired: boolean;
}

const ENDPOINTS: ApiEndpoint[] = [
  {
    method: 'GET',
    path: '/api/posts',
    description: 'Fetch all blog posts from the database (sorted by latest).',
    authRequired: false,
  },
  {
    method: 'GET',
    path: '/api/posts/{postId}',
    description: 'Retrieve detailed content and attributes of a single blog post.',
    params: 'postId',
    authRequired: false,
  },
  {
    method: 'POST',
    path: '/api/posts',
    description: 'Create a new blog post. Requires valid user JWT authentication.',
    requestBody: JSON.stringify({
      title: 'Exploring Full-Stack Web Development',
      content: 'Blogging platform integrations using Node.js servers, Firestore structures, and authorization controls...',
      authorId: 'CURRENT_USER_UID',
      authorName: 'CURRENT_USER_NAME',
      authorEmail: 'CURRENT_USER_EMAIL',
    }, null, 2),
    authRequired: true,
  },
  {
    method: 'PUT',
    path: '/api/posts/{postId}',
    description: 'Edit title or body content of a post. Can only be edited by its creator.',
    params: 'postId',
    requestBody: JSON.stringify({
      title: 'Exploring Full-Stack Web Development (Updated)',
      content: 'Refactoring the post using esbuild, tsx, and secure Firestore Rule updates...',
    }, null, 2),
    authRequired: true,
  },
  {
    method: 'DELETE',
    path: '/api/posts/{postId}',
    description: 'Permanently remove a post. Access is strictly validated for authorization.',
    params: 'postId',
    authRequired: true,
  },
  {
    method: 'GET',
    path: '/api/posts/{postId}/comments',
    description: 'Load all comments belonging to a specific post.',
    params: 'postId',
    authRequired: false,
  },
  {
    method: 'POST',
    path: '/api/posts/{postId}/comments',
    description: 'Write a new comment to a post. Author identity is linked securely.',
    params: 'postId',
    requestBody: JSON.stringify({
      content: 'This full-stack approach makes standard web projects incredibly robust!',
      authorId: 'CURRENT_USER_UID',
      authorName: 'CURRENT_USER_NAME',
      authorEmail: 'CURRENT_USER_EMAIL',
    }, null, 2),
    authRequired: true,
  },
];

export default function ApiExplorer() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpoint>(ENDPOINTS[0]);
  const [postIdInput, setPostIdInput] = useState('example-post-id');
  const [commentIdInput, setCommentIdInput] = useState('example-comment-id');
  const [requestBody, setRequestBody] = useState(selectedEndpoint.requestBody || '');
  const [isLoading, setIsLoading] = useState(false);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>({});
  const [responseBody, setResponseBody] = useState<string>('');
  const [idToken, setIdToken] = useState<string>('');

  useEffect(() => {
    // Fetch active ID token to show standard bearer auth
    const fetchToken = async () => {
      if (auth.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          setIdToken(token);
        } catch (e) {
          console.error(e);
        }
      } else {
        setIdToken('');
      }
    };
    fetchToken();
  }, [auth.currentUser]);

  useEffect(() => {
    // Refresh request body when endpoint changes
    let body = selectedEndpoint.requestBody || '';
    if (auth.currentUser) {
      body = body
        .replace('CURRENT_USER_UID', auth.currentUser.uid)
        .replace('CURRENT_USER_NAME', auth.currentUser.displayName || 'Anonymous Developer')
        .replace('CURRENT_USER_EMAIL', auth.currentUser.email || '');
    }
    setRequestBody(body);
  }, [selectedEndpoint]);

  const getResolvedPath = () => {
    let path = selectedEndpoint.path;
    path = path.replace('{postId}', postIdInput);
    path = path.replace('{commentId}', commentIdInput);
    return path;
  };

  const executeApi = async () => {
    setIsLoading(true);
    setResponseStatus(null);
    setResponseBody('');
    setResponseHeaders({});

    const path = getResolvedPath();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        headers['Authorization'] = `Bearer ${token}`;
      } catch (err) {
        console.error('Failed to get token', err);
      }
    }

    const options: RequestInit = {
      method: selectedEndpoint.method,
      headers,
    };

    if (selectedEndpoint.method !== 'GET' && selectedEndpoint.method !== 'DELETE') {
      options.body = requestBody;
    }

    try {
      const startTime = performance.now();
      const res = await fetch(path, options);
      const endTime = performance.now();
      const duration = Math.round(endTime - startTime);

      setResponseStatus(res.status);
      
      const headersObj: Record<string, string> = {
        'content-type': res.headers.get('content-type') || 'application/json',
        'server': 'Express / Node.js',
        'x-response-time': `${duration}ms`,
      };
      setResponseHeaders(headersObj);

      const json = await res.json();
      setResponseBody(JSON.stringify(json, null, 2));
    } catch (err) {
      setResponseStatus(500);
      setResponseBody(JSON.stringify({ error: 'Failed to contact Express server', details: String(err) }, null, 2));
    } finally {
      setIsLoading(false);
    }
  };

  const getCurlSnippet = () => {
    const headers = `-H "Content-Type: application/json" ${
      idToken ? `\\\n  -H "Authorization: Bearer ${idToken.substring(0, 15)}..."` : ''
    }`;
    const data = selectedEndpoint.method !== 'GET' && selectedEndpoint.method !== 'DELETE'
      ? `\\\n  -d '${requestBody.replace(/\s+/g, ' ')}'`
      : '';
    return `curl -X ${selectedEndpoint.method} "${window.location.origin}${getResolvedPath()}" \\\n  ${headers} ${data}`;
  };

  const getBadgeColor = (method: string) => {
    switch (method) {
      case 'GET': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'POST': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'PUT': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'DELETE': return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default: return 'bg-white/10 text-slate-300 border-white/10';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* List of Endpoints */}
      <div className="lg:col-span-1 space-y-4">
        <div className="bg-white/5 rounded-xl border border-white/10 shadow-md p-4">
          <h2 className="text-sm font-semibold text-white uppercase tracking-wider mb-3 flex items-center space-x-2">
            <Terminal className="h-4 w-4 text-slate-400" />
            <span>API Endpoints</span>
          </h2>
          <div className="space-y-1.5">
            {ENDPOINTS.map((ep, idx) => {
              const active = selectedEndpoint.path === ep.path && selectedEndpoint.method === ep.method;
              return (
                <button
                  key={idx}
                  onClick={() => setSelectedEndpoint(ep)}
                  className={`w-full text-left p-3 rounded-lg border text-xs transition-all duration-150 flex flex-col space-y-1 ${
                    active
                      ? 'border-indigo-500/30 bg-indigo-500/10 shadow-sm'
                      : 'border-white/5 bg-white/5 hover:bg-white/8 hover:border-white/10'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <span className={`px-1.5 py-0.5 font-mono text-[10px] font-bold border rounded ${getBadgeColor(ep.method)}`}>
                      {ep.method}
                    </span>
                    <span className={`font-mono font-medium truncate ${active ? 'text-indigo-300 font-bold' : 'text-slate-300'}`}>
                      {ep.path}
                    </span>
                  </div>
                  <p className="text-slate-400 leading-normal line-clamp-1">{ep.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Parameter Settings */}
        {selectedEndpoint.params && (
          <div className="bg-white/5 rounded-xl border border-white/10 shadow-md p-4">
            <h2 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Path Parameters</h2>
            <div className="space-y-3">
              {selectedEndpoint.path.includes('{postId}') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">postId</label>
                  <input
                    type="text"
                    value={postIdInput}
                    onChange={(e) => setPostIdInput(e.target.value)}
                    className="w-full font-mono text-xs p-2 border border-white/10 bg-white/5 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}
              {selectedEndpoint.path.includes('{commentId}') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">commentId</label>
                  <input
                    type="text"
                    value={commentIdInput}
                    onChange={(e) => setCommentIdInput(e.target.value)}
                    className="w-full font-mono text-xs p-2 border border-white/10 bg-white/5 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Auth warning/indicator */}
        <div className={`p-4 rounded-xl border flex items-start space-x-3 text-xs leading-normal ${
          auth.currentUser
            ? 'bg-emerald-950/20 border-emerald-500/15 text-emerald-200'
            : 'bg-amber-950/20 border-amber-500/15 text-amber-200'
        }`}>
          {auth.currentUser ? (
            <>
              <CheckCircle className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Authenticated Session Active</p>
                <p className="text-emerald-400 mt-0.5">Authorization tokens are automatically attached to private requests.</p>
              </div>
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Unauthenticated Sandbox</p>
                <p className="text-amber-400 mt-0.5">Private APIs requiring ownership matching will yield a 403 / 500 error. Log in using the Navbar above.</p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Editor & Execution Panel */}
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white/5 rounded-xl border border-white/10 shadow-md overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-black/40 px-4 py-3">
            <div className="flex items-center space-x-2.5">
              <span className={`px-2 py-0.5 font-mono text-[11px] font-bold border rounded ${getBadgeColor(selectedEndpoint.method)}`}>
                {selectedEndpoint.method}
              </span>
              <span className="font-mono text-xs font-semibold text-white truncate max-w-[250px] sm:max-w-md">
                {getResolvedPath()}
              </span>
            </div>
            <button
              onClick={executeApi}
              disabled={isLoading}
              className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5 disabled:text-slate-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all duration-150 cursor-pointer shadow-md shadow-indigo-950/20"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>{isLoading ? 'Executing...' : 'Send Request'}</span>
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Description */}
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1">Description</h3>
              <p className="text-xs text-slate-300 leading-normal">{selectedEndpoint.description}</p>
            </div>

            {/* Request Body (If writing/updating) */}
            {(selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') && (
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5">JSON Payload</h3>
                <textarea
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  className="w-full h-32 font-mono text-xs p-3 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 bg-black/40 text-slate-100"
                />
              </div>
            )}

            {/* Equivalent cURL */}
            <div>
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5">Equivalent cURL</h3>
              <div className="p-3 bg-black/60 border border-white/5 rounded-lg text-slate-200 font-mono text-[10px] sm:text-xs overflow-x-auto whitespace-pre leading-relaxed select-all">
                {getCurlSnippet()}
              </div>
            </div>
          </div>
        </div>

        {/* Response Console */}
        <div className="bg-black rounded-xl border border-white/10 shadow-lg overflow-hidden text-slate-200">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0d0d0d] px-4 py-3">
            <div className="flex items-center space-x-2">
              <Terminal className="h-4 w-4 text-indigo-400" />
              <span className="font-mono text-xs font-semibold">Response Console</span>
            </div>
            {responseStatus !== null && (
              <div className="flex items-center space-x-2">
                <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                  responseStatus >= 200 && responseStatus < 300
                    ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/50'
                    : 'bg-rose-950/80 text-rose-400 border border-rose-800/50'
                }`}>
                  Status: {responseStatus}
                </span>
              </div>
            )}
          </div>

          <div className="p-4 space-y-3.5">
            {responseStatus !== null ? (
              <>
                {/* Headers */}
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 font-mono">Response Headers</p>
                  <pre className="text-[11px] font-mono text-indigo-400 leading-normal">
                    {Object.entries(responseHeaders).map(([k, v]) => `${k}: ${v}`).join('\n')}
                  </pre>
                </div>

                {/* Body */}
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 font-mono">Response Payload</p>
                  <pre className="text-xs font-mono text-emerald-400 overflow-x-auto bg-black/60 p-3 rounded-lg max-h-72 leading-relaxed whitespace-pre-wrap">
                    {responseBody}
                  </pre>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 space-y-2">
                <Code className="h-8 w-8 text-slate-600 animate-pulse" />
                <p className="text-xs font-mono">Execute endpoint to generate response output stream.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
