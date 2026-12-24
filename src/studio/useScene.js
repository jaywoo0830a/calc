import { useEffect, useRef, useState } from 'react';
import runtime from 'virtual:scene-runtime';
import { starter } from './starter.js';

const initial = { paused: false, grid: false, axes: false, projection: 'perspective' };
const documentHtml = `<!doctype html><meta charset="utf-8">
<style>*{margin:0}html,body,#scene{height:100%;overflow:hidden}canvas{display:block}</style>
<div id="scene"></div><script src="${runtime}" onerror="parent.postMessage({type:'failure',message:'Could not load the scene runtime.'},'*')"></script>`;

export function useScene(autoRun, visible, onFailure) {
  const frame = useRef(null);
  const [job, setJob] = useState(() => (autoRun ? { id: 1, code: starter } : null));
  const [status, setStatus] = useState(autoRun ? 'Loading' : 'Not run');
  const [settings, setSettings] = useState(initial);
  const [params, setParams] = useState([]);
  const [logs, setLogs] = useState([]);
  const [camera, setCamera] = useState(null);
  const send = (type, value, id) => frame.current?.contentWindow?.postMessage({ type, value, id }, '*');

  function run(code) {
    setJob((last) => ({ id: (last?.id ?? 0) + 1, code }));
    setStatus('Loading');
    setSettings(initial);
    setParams([]);
    setLogs([]);
    setCamera(null);
  }
  useEffect(() => {
    if (!job) return;
    const el = frame.current;
    const timeout = setTimeout(
      () =>
        receive({
          source: el.contentWindow,
          data: {
            type: 'failure',
            message: 'Scene did not start. Check WebGL support and run again.',
          },
        }),
      20000,
    );
    const append = (entries) => setLogs((old) => [...old, ...entries].slice(-100));
    function receive({ source, data }) {
      if (!el.contentWindow || source !== el.contentWindow || !data) return;
      switch (data.type) {
        case 'boot':
          send('run', job.code);
          break;
        case 'camera':
          setCamera(data.perspective ? 'perspective' : 'orthographic');
          break;
        case 'ready':
          clearTimeout(timeout);
          setParams(data.params.map((p) => ({ ...p, initial: p.value })));
          setStatus('Ready');
          break;
        case 'logs':
          append(data.batch);
          break;
        case 'failure':
          clearTimeout(timeout);
          setStatus('Error');
          append([{ ...data, level: 'error', line: onFailure(data, job.code) }]);
          break;
      }
    }
    window.addEventListener('message', receive);
    el.srcdoc = documentHtml;
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
    };
  }, [job, onFailure]);
  useEffect(() => {
    const update = () => send('visibility', visible && !document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [visible, status, job]);

  function control(type, value) {
    if (type === 'view') {
      if (['reset', 'perspective', 'orthographic'].includes(value))
        setSettings((s) => ({ ...s, projection: value === 'reset' ? 'perspective' : value }));
    } else setSettings((s) => ({ ...s, [type]: value }));
    send(type === 'paused' ? 'pause' : type, value);
  }
  function change(id, value) {
    setParams((old) =>
      old.map((p) => (id === undefined ? { ...p, value: p.initial } : p.id === id ? { ...p, value } : p)),
    );
    send(id === undefined ? 'reset' : 'param', value, id);
  }
  return { job, frame, run, status, settings, control, params, change, logs, clear: () => setLogs([]), camera };
}
