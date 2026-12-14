import { useNavigate, useParams } from 'react-router-dom';
import { useApi, useTitle } from '../../lib/hooks';
import { useSite } from '../../lib/site';
import { Loader, ErrorBox } from '../../components/ui';
import TestResultView from './TestResultView';
import DetailedSolutionView from './DetailedSolutionView';

export function Result() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { site } = useSite();
  const { data, error, loading, reload } = useApi(`/attempts/${attemptId}`);
  useTitle('Your Result');
  if (loading) return <Loader text="Loading your result…" />;
  if (error)
    return (
      <div className="page-narrow">
        <ErrorBox message={error} onRetry={reload} />
      </div>
    );
  const r = data.result;
  return (
    <TestResultView
      result={r}
      cutoffLabel={site?.cutoffLabel}
      cutoffPercent={Number(site?.cutoffPercent ?? 50)}
      onViewSolutions={() => navigate(`/results/${attemptId}/solutions`)}
      onViewLeaderboard={() => navigate(`/ranks?test=${r.test.id}`)}
      onReattempt={() => navigate(`/tests/${r.test.id}/start`)}
      onGoHome={() => navigate('/')}
    />
  );
}

export function Solutions() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { site } = useSite();
  const { data, error, loading, reload } = useApi(`/attempts/${attemptId}`);
  useTitle('Solutions');
  if (loading) return <Loader text="Loading solutions…" />;
  if (error)
    return (
      <div className="page-narrow">
        <ErrorBox message={error} onRetry={reload} />
      </div>
    );
  if (!data.questions.length)
    return (
      <div className="page-narrow">
        <ErrorBox message="This test has no questions any more." />
      </div>
    );
  return (
    <DetailedSolutionView
      questions={data.questions}
      userAnswers={data.result.answers}
      negativeMarking={data.result.test.negativeMarking}
      brandLine={`${site?.brandName || 'NURSE'} ${site?.brandHighlight || 'SATHI'} • ${site?.heroSubtitle || ''}`}
      helpline={site?.helpline || ''}
      onBackToResult={() => navigate(`/results/${attemptId}`)}
      onGoHome={() => navigate('/')}
    />
  );
}
