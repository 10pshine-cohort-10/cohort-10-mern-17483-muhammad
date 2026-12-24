import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import Feedback from './components/Feedback.jsx';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import './styles/notes.css';

const NoteEditor = lazy(() => import('./pages/NoteEditor.jsx'));
const noteEditorRoute = (
  <Suspense fallback={<Feedback>Loading editor…</Feedback>}>
    <NoteEditor />
  </Suspense>
);

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="notes/new" element={noteEditorRoute} />
          <Route path="notes/:noteId" element={noteEditorRoute} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
