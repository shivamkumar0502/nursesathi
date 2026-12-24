import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { get, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Loader, ErrorBox } from '../../components/ui';
import { PremiumModal } from '../../components/Premium';
import TestTakingView from './TestTakingView';

const keyFor = (id) => `ns_progress_${id}`;

function loadProgress(id, durationMinutes) {
  try {
    const p = JSON.parse(localStorage.getItem(keyFor(id)) || 'null');
    if (p && p.endsAt > Date.now() && p.duration === durationMinutes) return p;
  } catch {
    /* ignore */
  }
  return null;
}

export default function TestTake() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [needsPremium, setNeedsPremium] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    get(`/tests/${id}/questions`)
      .then((d) => {
        if (!d.questions.length) throw new Error('This test has no questions yet.');
        setData(d);
      })
      .catch((e) => {
        setError(e.message);
        if (e.code === 'PREMIUM_REQUIRED') setNeedsPremium(true);
      });
  }, [id]);

  // Start a new attempt or continue the one saved on this device.
  const session = useMemo(() => {
    if (!data) return null;
    const saved = loadProgress(id, data.test.durationMinutes);
    if (saved) return saved;
    const fresh = { endsAt: Date.now() + data.test.durationMinutes * 60000, duration: data.test.durationMinutes, answers: {}, marked: [] };
    try {
      localStorage.setItem(keyFor(id), JSON.stringify(fresh));
    } catch {
      /* ignore */
    }
    return fresh;
  }, [data, id]);

  const saveProgress = (answers, marked) => {
    if (!session) return;
    try {
      localStorage.setItem(keyFor(id), JSON.stringify({ ...session, answers, marked }));
    } catch {
      /* ignore */
    }
  };

  const clearProgress = () => {
    try {
      localStorage.removeItem(keyFor(id));
    } catch {
      /* ignore */
    }
  };

  const submit = async (payload) => {
    setSubmitting(true);
    setSubmitError('');
    try {
      const d = await post(`/tests/${id}/submit`, payload);
      clearProgress();
      navigate(`/results/${d.result.attemptId}`, { replace: true, state: { fresh: true } });
    } catch (e) {
      setSubmitting(false);
      setSubmitError(e.message);
      throw e;
    }
  };

  if (error)
    return (
      <div className="page-narrow">
        <ErrorBox message={error} />
        <button onClick={() => navigate('/tests')} className="btn-light mt-3 w-full">
          Back to tests
        </button>
        {needsPremium && <PremiumModal onClose={() => setNeedsPremium(false)} />}
      </div>
    );
  if (!data || !session) return <Loader text="Loading test…" />;

  return (
    <>
      {submitError && (
        <div className="fixed left-1/2 top-3 z-[70] w-[92%] max-w-sm -translate-x-1/2">
          <ErrorBox message={`Could not submit: ${submitError}. Your answers are still here — please try again.`} />
        </div>
      )}
      <TestTakingView
        test={data.test}
        questions={data.questions}
        endsAt={session.endsAt}
        watermark={[user?.name, user?.email].filter(Boolean).join(' • ')}
        initialAnswers={session.answers}
        initialMarked={session.marked}
        onProgress={saveProgress}
        submitting={submitting}
        onSubmitTest={submit}
        onExitTest={() => {
          clearProgress();
          navigate('/tests');
        }}
      />
    </>
  );
}
