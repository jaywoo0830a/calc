import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Calculator from './pages/Calculator.jsx';
import Viewer from './pages/Viewer.jsx';
import Playground from './pages/Playground.jsx';
import Units from './pages/Units.jsx';
import Relation from './pages/Relation.jsx';
import RelationTutorial from './pages/RelationTutorial.jsx';
import Vocab from './pages/Vocab.jsx';
import Problems from './pages/Problems.jsx';
import Concepts from './pages/Concepts.jsx';
import Summaries from './pages/Summaries.jsx';
import {lazy, Suspense} from 'react';
import TexTutorial from './pages/TexTutorial.jsx';
import CustomCursor from './components/CustomCursor.jsx';
import WordLookup from './components/WordLookup.jsx';
import RangeSelect from './components/RangeSelect.jsx';
import RecentNav from './components/RecentNav.jsx';

const ToKaTeX = lazy(()=>import('./pages/ToKaTeX.jsx'));

export default function App() {
  return (
    <BrowserRouter>
      <CustomCursor />
      <WordLookup />
      <RangeSelect />
      <RecentNav />
      <Routes>
        <Route path="/" element={<Calculator />} />
        <Route path="/viewer" element={<Viewer />} />
        <Route path="/playground" element={<Playground />} />
        <Route path="/units" element={<Units />} />
        <Route path="/relation" element={<Relation />}>
          <Route path="tutorial/:topic?" element={<RelationTutorial />} />
        </Route>
        <Route path="/problems" element={<Problems />} />
        <Route path="/concepts" element={<Concepts />} />
        <Route path="/summaries" element={<Summaries />} />
        <Route path="/to-katex" element={<Suspense fallback={<p>Loading editor…</p>}><ToKaTeX /></Suspense>}>
          <Route path="tutorial" element={<TexTutorial />} />
        </Route>
        <Route path="/vocab" element={<Vocab />} />
      </Routes>
    </BrowserRouter>
  );
}
