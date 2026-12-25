import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import ClearGate from '../components/ClearGate.jsx';
import { useClearGate } from '../hooks/useClearGate.js';
import { setPendingProblem, setReview } from '../lib/problemJump.js';
import Library from '../problems/Library.jsx';
import { Detail, Feedback } from '../problems/Controls.jsx';
import { useExercises } from '../problems/useExercises.js';

export default function Problems() {
  const navigate = useNavigate();
  const { gateProps, requireClear } = useClearGate();
  const store = useExercises(requireClear);
  const [filters, setFilters] = useState({});
  function open(p) {
    if (p) setPendingProblem(p);
    navigate('/viewer');
  }
  function start(list) {
    setReview(list.map((p) => p.id));
    navigate('/viewer');
  }
  return (
    <AppLayout className="ex-page">
      <div className="ex-ui ex-scroll" key={store.active?.id || 'all'}>
        <div className="ex-wrap">
          <header className="ex-line">
            <h1>Problems</h1>
            <button onClick={() => open()}>Open viewer ↗</button>
          </header>
          {store.active ? (
            <Detail key={store.active.id} {...{ open, store, start }} />
          ) : (
            <Library {...{ open, store, start, filters, setFilters }} />
          )}
          <Feedback store={store} />
        </div>
      </div>
      <ClearGate {...gateProps} />
    </AppLayout>
  );
}
