import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';

const app = express();
const PORT = 3000;

app.use(express.json());

// Helper functions to marshal/unmarshal Firestore REST API payloads
function unwrapValue(val: any): any {
  if (!val) return null;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.integerValue !== undefined) return parseInt(val.integerValue, 10);
  if (val.doubleValue !== undefined) return parseFloat(val.doubleValue);
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.timestampValue !== undefined) return val.timestampValue;
  if (val.arrayValue !== undefined) {
    return (val.arrayValue.values || []).map((v: any) => unwrapValue(v));
  }
  if (val.mapValue !== undefined) {
    const res: any = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      res[k] = unwrapValue(v);
    }
    return res;
  }
  return null;
}

function fromFirestore(doc: any) {
  if (!doc || !doc.fields) return null;
  const result: any = { id: doc.name.split('/').pop() };
  for (const [key, value] of Object.entries(doc.fields)) {
    result[key] = unwrapValue(value);
  }
  return result;
}

function wrapValue(val: any): any {
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: val.toString() };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === 'object' && val !== null && val.seconds !== undefined) {
    return { timestampValue: new Date(val.seconds * 1000).toISOString() };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(v => wrapValue(v)) } };
  }
  if (typeof val === 'object' && val !== null) {
    const fields: any = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = wrapValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function toFirestoreFields(obj: any) {
  const fields: any = {};
  for (const [key, val] of Object.entries(obj)) {
    if (key === 'id') continue;
    fields[key] = wrapValue(val);
  }
  return { fields };
}

// REST endpoints proxying to Firestore REST API
const BASE_FIRESTORE_URL = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

// Get authorization header for proxying
function getAuthHeader(req: express.Request): Record<string, string> {
  const authHeader = req.headers.authorization;
  return authHeader ? { 'Authorization': authHeader } : {};
}

// REST Endpoint: Get all posts
app.get('/api/posts', async (req, res) => {
  try {
    const response = await fetch(`${BASE_FIRESTORE_URL}/posts`, {
      headers: getAuthHeader(req),
    });
    
    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Firestore error', details: errText });
    }

    const data: any = await response.json();
    const posts = (data.documents || []).map(fromFirestore).filter(Boolean);
    
    // Sort posts by createdAt desc on backend
    posts.sort((a: any, b: any) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Get specific post
app.get('/api/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${id}`, {
      headers: getAuthHeader(req),
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Post not found' });
    }

    const doc = await response.json();
    res.json(fromFirestore(doc));
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Create post
app.post('/api/posts', async (req, res) => {
  try {
    const payload = req.body;
    // Add server-validated timestamps
    const now = new Date();
    const postPayload = {
      ...payload,
      createdAt: now,
      updatedAt: now,
      likesCount: 0,
    };

    const firestorePayload = toFirestoreFields(postPayload);
    // Auto-generate document ID if not provided
    const postId = payload.id || `post_${Math.random().toString(36).substring(2, 11)}`;

    const response = await fetch(`${BASE_FIRESTORE_URL}/posts?documentId=${postId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(req),
      },
      body: JSON.stringify(firestorePayload),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Failed to create post', details: errText });
    }

    const doc = await response.json();
    res.status(201).json(fromFirestore(doc));
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Update post
app.put('/api/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const payload = req.body;
    const now = new Date();
    
    // Set update fields
    const updatedPayload = {
      ...payload,
      updatedAt: now,
    };

    const firestorePayload = toFirestoreFields(updatedPayload);
    
    // We update using PATCH with mask query params to mimic Firestore's patch behaviors
    const updateMasks = Object.keys(updatedPayload)
      .filter(k => k !== 'id' && k !== 'createdAt')
      .map(k => `updateMask.fieldPaths=${k}`)
      .join('&');

    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${id}?${updateMasks}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(req),
      },
      body: JSON.stringify(firestorePayload),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Failed to update post', details: errText });
    }

    const doc = await response.json();
    res.json(fromFirestore(doc));
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Delete post
app.delete('/api/posts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${id}`, {
      method: 'DELETE',
      headers: getAuthHeader(req),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Failed to delete post', details: errText });
    }

    res.json({ success: true, message: `Post ${id} deleted successfully` });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Get comments for a post
app.get('/api/posts/:postId/comments', async (req, res) => {
  try {
    const { postId } = req.params;
    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${postId}/comments`, {
      headers: getAuthHeader(req),
    });

    if (!response.ok) {
      // If no comments subcollection exist, return empty array
      return res.json([]);
    }

    const data: any = await response.json();
    const comments = (data.documents || []).map(fromFirestore).filter(Boolean);
    
    // Sort comments by createdAt asc
    comments.sort((a: any, b: any) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateA - dateB;
    });

    res.json(comments);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Create comment
app.post('/api/posts/:postId/comments', async (req, res) => {
  try {
    const { postId } = req.params;
    const payload = req.body;
    const now = new Date();

    const commentPayload = {
      ...payload,
      postId,
      createdAt: now,
    };

    const firestorePayload = toFirestoreFields(commentPayload);
    const commentId = `comment_${Math.random().toString(36).substring(2, 11)}`;

    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${postId}/comments?documentId=${commentId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(req),
      },
      body: JSON.stringify(firestorePayload),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Failed to create comment', details: errText });
    }

    const doc = await response.json();
    res.status(201).json(fromFirestore(doc));
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// REST Endpoint: Delete comment
app.delete('/api/posts/:postId/comments/:commentId', async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const response = await fetch(`${BASE_FIRESTORE_URL}/posts/${postId}/comments/${commentId}`, {
      method: 'DELETE',
      headers: getAuthHeader(req),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: 'Failed to delete comment', details: errText });
    }

    res.json({ success: true, message: `Comment ${commentId} deleted successfully` });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

// Server boot and Vite middleware placement
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Blog Platform Engine] Running full-stack server at http://localhost:${PORT}`);
  });
}

startServer();
