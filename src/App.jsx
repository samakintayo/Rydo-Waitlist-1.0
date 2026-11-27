import { usePath } from './lib/router.jsx';
import Landing from './pages/Landing.jsx';
import Waitlist from './pages/Waitlist.jsx';
import Policies from './pages/Policies.jsx';

export default function App() {
  const path = usePath().replace(/\/+$/, '') || '/';
  if (path === '/waitlist') return <Waitlist />;
  if (path === '/policies' || path.startsWith('/policies/')) return <Policies path={path} />;
  return <Landing />;
}
