import './styles.css';
import { createRoot } from 'react-dom/client';
import { useLocation } from './lib.js';
import { Footer, Header, Toast } from './ui.jsx';
import { SearchSheet } from './search.jsx';
import Home from './pages/Home.jsx';
import Shop from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Order from './pages/Order.jsx';
import { CustomPc, Repair, Starlink } from './pages/Requests.jsx';
import Admin from './admin/Admin.jsx';
import { Empty } from './ui.jsx';
import { Link } from './lib.js';

const TITLES = { '/': 'Tested phones, laptops and gadgets', '/shop': 'Shop', '/cart': 'Cart', '/repair': 'Report a fault', '/services/starlink': 'Starlink kits and installation', '/services/custom-pc': 'Custom desktops', '/admin': 'Admin' };

function route(path) {
  let m;
  if (path === '/') return <Home />;
  if (path === '/shop') return <Shop />;
  if ((m = path.match(/^\/product\/([\w-]+)$/))) return <Product key={m[1]} slug={m[1]} />;
  if (path === '/cart') return <Cart />;
  if ((m = path.match(/^\/order\/([A-Z0-9-]+)$/))) return <Order code={m[1]} />;
  if (path === '/repair') return <Repair />;
  if (path === '/services/starlink') return <Starlink />;
  if (path === '/services/custom-pc') return <CustomPc />;
  return <main className="wrap" style={{ paddingTop: 48 }}><Empty title="Page not found"><Link to="/">Go to the home page</Link></Empty></main>;
}

function App() {
  const loc = useLocation();
  const path = loc.split('?')[0].replace(/\/$/, '') || '/';
  if (path === '/admin' || path.startsWith('/admin/')) {
    const section = path.split('/')[2];
    document.title = `${section ? section.charAt(0).toUpperCase() + section.slice(1) : 'Dashboard'} · DrFix back office`;
    return <><Admin /><Toast /></>;
  }
  document.title = `${TITLES[path] || 'DrFix'} · DrFix`;
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <Header />
      <div id="main">{route(path)}</div>
      <Footer />
      <Toast />
      <SearchSheet />
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
