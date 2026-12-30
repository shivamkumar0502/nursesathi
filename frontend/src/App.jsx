import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import Footer from './components/Footer';
import { Loader, OfflineBanner, ErrorBoundary } from './components/ui';
import { RequireAuth } from './components/RequireAuth';
import Home from './pages/user/Home';
import { useTitle } from './lib/hooks';

// Pages are downloaded only when opened, so the first screen loads fast on mobile data.
const Tests = lazy(() => import('./pages/user/Tests'));
const TestTake = lazy(() => import('./pages/user/TestTake'));
const Result = lazy(() => import('./pages/user/Result').then((m) => ({ default: m.Result })));
const Solutions = lazy(() => import('./pages/user/Result').then((m) => ({ default: m.Solutions })));
const Ranks = lazy(() => import('./pages/user/Ranks'));
const About = lazy(() => import('./pages/user/About'));
const InstallApp = lazy(() => import('./pages/user/InstallApp'));
const Privacy = lazy(() => import('./pages/user/Privacy'));
const Notes = lazy(() => import('./pages/user/Notes'));
const Classes = lazy(() => import('./pages/user/Classes'));
const Jobs = lazy(() => import('./pages/user/Jobs').then((m) => ({ default: m.Jobs })));
const JobDetail = lazy(() => import('./pages/user/Jobs').then((m) => ({ default: m.JobDetail })));
const Login = lazy(() => import('./pages/user/Auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('./pages/user/Auth').then((m) => ({ default: m.Register })));
const Profile = lazy(() => import('./pages/user/Profile'));
const LatestExplanations = lazy(() => import('./pages/user/Profile').then((m) => ({ default: m.LatestExplanations })));
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// Student layout: header on top; tab bar at the bottom on phones.
function UserLayout({ bottomNav = true }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-slate-100">
      <OfflineBanner />
      <Header />
      <main id="main" className="flex-1">
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {bottomNav && <BottomNav />}
    </div>
  );
}

function NotFound() {
  useTitle('Page not found');
  return (
    <div className="page text-center">
      <div className="pt-10 text-4xl">🩺</div>
      <h2 className="mt-2 text-lg font-black text-slate-900">Page not found</h2>
      <p className="text-sm text-slate-500">The link may be old or typed wrongly.</p>
      <Link to="/" className="btn-primary mt-4">
        Go to home
      </Link>
    </div>
  );
}

const authed = (el) => <RequireAuth>{el}</RequireAuth>;

export default function App() {
  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Routes>
        <Route element={<UserLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="app" element={<InstallApp />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="delete-account" element={<Privacy />} />
          <Route path="tests" element={<Tests />} />
          <Route path="ranks" element={<Ranks />} />
          <Route path="notes" element={<Notes />} />
          <Route path="classes" element={<Classes />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="jobs/:id" element={<JobDetail />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="profile" element={authed(<Profile />)} />
          <Route path="performance" element={<Navigate to="/profile" replace />} />
          <Route path="explanations" element={authed(<LatestExplanations />)} />
          <Route path="results/:attemptId" element={authed(<Result />)} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<UserLayout bottomNav={false} />}>
          <Route path="results/:attemptId/solutions" element={authed(<Solutions />)} />
        </Route>
        <Route
          path="tests/:id/start"
          element={authed(
            <Suspense fallback={<Loader text="Loading test…" />}>
              <TestTake />
            </Suspense>
          )}
        />
        <Route
          path="admin/*"
          element={
            <RequireAuth admin>
              <Suspense fallback={<Loader text="Opening admin panel…" />}>
                <AdminApp />
              </Suspense>
            </RequireAuth>
          }
        />
      </Routes>
    </ErrorBoundary>
  );
}
