import AppLayout from './components/AppLayout.jsx';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import Calculator from './pages/Calculator.jsx';
import { lazy, Suspense, useEffect, useState } from 'react';
import { AppStatus, useApp, RouteBoundary } from './pwa/AppOptions.jsx';
import WordLookup from './components/WordLookup.jsx';
import RangeSelect from './components/RangeSelect.jsx';
import RecentNav from './components/RecentNav.jsx';

const Viewer = lazy(() => import('./pages/Viewer.jsx'));
const Playground = lazy(() => import('./pages/Playground.jsx'));
const Units = lazy(() => import('./pages/Units.jsx'));
const Relation = lazy(() => import('./pages/Relation.jsx'));
const RelationTutorial = lazy(() => import('./pages/RelationTutorial.jsx'));
const Vocab = lazy(() => import('./pages/Vocab.jsx'));
const Problems = lazy(() => import('./pages/Problems.jsx'));
const Concepts = lazy(() => import('./pages/Concepts.jsx'));
const ToKaTeX = lazy(() => import('./pages/ToKaTeX.jsx'));
const TexTutorial = lazy(() => import('./pages/TexTutorial.jsx'));

export default function App() {
  return (
    <BrowserRouter>
      <WordLookup />
      <RangeSelect />
      <RecentNav />
      <AppStatus />
      <RouteBoundary>
        <Suspense
          fallback={
            <p role="status" className="pwa-loading">
              Opening…
            </p>
          }
        >
          <Routes>
            <Route path="/" element={<Calculator />} />
            <Route path="/viewer" element={<Viewer />} />
            <Route path="/playground" element={<Playground />} />
            <Route path="/units" element={<Units />} />
            <Route path="/relation" element={<Relation />}>
              <Route path="tutorial/:topic?" element={<RelationTutorial />} />
            </Route>
            <Route
              path="/problems"
              element={
                <OnlineRoute key="problems">
                  <Problems />
                </OnlineRoute>
              }
            />
            <Route
              path="/concepts"
              element={
                <OnlineRoute key="concepts">
                  <Concepts />
                </OnlineRoute>
              }
            />
            <Route path="/to-katex" element={<ToKaTeX />}>
              <Route path="tutorial" element={<TexTutorial />} />
            </Route>
            <Route
              path="/vocab"
              element={
                <OnlineRoute key="vocab">
                  <Vocab />
                </OnlineRoute>
              }
            />
          </Routes>
        </Suspense>
      </RouteBoundary>
    </BrowserRouter>
  );
}

function OnlineRoute({ children }) {
  // Keep a mounted editor alive when connectivity drops.
  const { online } = useApp();
  const [started, start] = useState(online);
  useEffect(() => {
    if (online) start(true);
  }, [online]);
  return started ? (
    children
  ) : (
    <AppLayout>
      <div className="pwa-loading">
        <h2>Connection required</h2>
        <p>This page will open when you reconnect.</p>
        <Link to="/">Calculator</Link> · <Link to="/viewer">Local documents</Link>
      </div>
    </AppLayout>
  );
}
