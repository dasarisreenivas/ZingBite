import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ModalProvider } from './context/ModalContext';
import { ThemeProvider } from './context/ThemeContext';
import { WishlistProvider } from './context/WishlistContext';

import Header from './components/Header';
import Footer from './components/Footer';
import AIAssistant from './components/AIAssistant';
import ProtectedRoute from './components/ProtectedRoute';
import ZingBiteLoader from './components/loader/ZingBiteLoader';
import ErrorBoundary from './components/ErrorBoundary';
import { trackPageView } from './utils/analytics';
import { HomeIntro } from './pages/AuthLogo';
import Login from './pages/Login';
import Register from './pages/Register';

const Home = React.lazy(() => import('./pages/Home'));
const Menu = React.lazy(() => import('./pages/Menu'));
const Restaurants = React.lazy(() => import('./pages/Restaurants'));
const Cart = React.lazy(() => import('./pages/Cart'));
const Checkout = React.lazy(() => import('./pages/Checkout'));
const Info = React.lazy(() => import('./pages/Info'));
const Profile = React.lazy(() => import('./pages/Profile'));
const Mailbox = React.lazy(() => import('./pages/Mailbox'));
const OrderTracking = React.lazy(() => import('./pages/OrderTracking'));
const DeliveryDashboard = React.lazy(() => import('./pages/DeliveryDashboard'));
const RestaurantDashboard = React.lazy(() => import('./pages/RestaurantDashboard'));
const CareerPortal = React.lazy(() => import('./pages/CareerPortal'));
const SuperAdminDashboard = React.lazy(() => import('./pages/SuperAdminDashboard'));
const VRPDashboard = React.lazy(() => import('./pages/VRPDashboard'));
const SDUIDashboard = React.lazy(() => import('./pages/SDUIDashboard'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const Wishlist = React.lazy(() => import('./pages/Wishlist'));
const PartnerWithUs = React.lazy(() => import('./pages/PartnerWithUs'));
const RideWithUs = React.lazy(() => import('./pages/RideWithUs'));
const JobApply = React.lazy(() => import('./pages/JobApply'));
const PerformanceAnalytics = React.lazy(() => import('./pages/PerformanceAnalytics'));

// Scroll to top on route change
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname]);
  return null;
}

function PageViewTracker() {
  const location = useLocation();
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);
  return null;
}

function InteractionFX() {
  return null;
}

function HomeEntry() {
  return (
    <>
      <HomeIntro />
      <React.Suspense fallback={null}>
        <Home />
      </React.Suspense>
    </>
  );
}

function RouteMotionFrame({ children }) {
  const location = useLocation();
  const action = useNavigationType();
  const success = action === 'PUSH' && location.state?.authSuccess;
  const message = success === 'login' ? 'Signed in' : success === 'register' ? 'Account created' : '';
  return (
    <>
      {message && (
        <div key={location.key} className="auth-success" role="status">
          <CircleCheck size={21} aria-hidden="true" />
          {message}
        </div>
      )}
      <div className="route-motion-frame" key={`${location.pathname}${location.search}`}>
        {children}
      </div>
    </>
  );
}




function App() {
  return (
    <ThemeProvider>
      <ModalProvider>
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>
              <Router basename="/zingbite">
                <ScrollToTop />
                <PageViewTracker />
                <InteractionFX />
                <div className="app-shell">
                  <Header />
                  <main className="app-main">
                    <ErrorBoundary>
                      <React.Suspense fallback={<ZingBiteLoader />}>
                        <RouteMotionFrame>
                          <Routes>
                            <Route path="/" element={<HomeEntry />} />
                            <Route path="/home" element={<HomeEntry />} />
                            <Route path="/restaurants" element={<Restaurants />} />
                            <Route path="/menu" element={<Menu />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                            <Route path="/info/:sectionId" element={<Info />} />
                            <Route path="/about-us" element={<Info />} />
                            <Route path="/team" element={<Info />} />
                            <Route path="/blog" element={<Info />} />
                            <Route path="/help-faq" element={<Info />} />
                            <Route path="/contact-us" element={<Info />} />
                            <Route path="/partner-with-us" element={<PartnerWithUs />} />
                            <Route path="/ride-with-us" element={<RideWithUs />} />
                            <Route path="/terms" element={<Info />} />
                            <Route path="/privacy" element={<Info />} />
                            <Route path="/cookies" element={<Info />} />
                            <Route path="/refunds" element={<Info />} />
                            <Route path="/cart" element={<ProtectedRoute><Cart /></ProtectedRoute>} />
                            <Route path="/wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />
                            <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
                            <Route path="/profile/:section?" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                            <Route path="/mail-inbox" element={<ProtectedRoute><Mailbox /></ProtectedRoute>} />
                            <Route path="/track-order" element={<ProtectedRoute><OrderTracking /></ProtectedRoute>} />
                            <Route path="/careers" element={<ProtectedRoute><CareerPortal /></ProtectedRoute>} />
                            <Route path="/careers/jobs/:jobId" element={<ProtectedRoute><CareerPortal /></ProtectedRoute>} />
                            <Route path="/careers/jobs/:jobId/apply" element={<ProtectedRoute><JobApply /></ProtectedRoute>} />
                            <Route path="/delivery" element={<ProtectedRoute allowedRoles={['delivery_partner']}><DeliveryDashboard /></ProtectedRoute>} />
                            <Route path="/analytics" element={<PerformanceAnalytics />} />
                            <Route path="/performance-analytics" element={<PerformanceAnalytics />} />
                            <Route path="/restaurant-admin" element={<ProtectedRoute allowedRoles={['restaurant_admin']}><RestaurantDashboard /></ProtectedRoute>} />
                            <Route path="/admin" element={<ProtectedRoute allowedRoles={['super_admin']}><SuperAdminDashboard /></ProtectedRoute>} />
                            <Route path="/sdui-portal" element={<ProtectedRoute allowedRoles={['super_admin']}><SDUIDashboard /></ProtectedRoute>} />
                            <Route path="/vrp" element={<ProtectedRoute allowedRoles={['super_admin']}><VRPDashboard /></ProtectedRoute>} />
                            <Route path="*" element={<NotFound />} />
                          </Routes>
                        </RouteMotionFrame>
                      </React.Suspense>
                    </ErrorBoundary>
                  </main>
                  <AIAssistant />
                  <Footer />
                </div>
              </Router>
            </CartProvider>
          </WishlistProvider>
        </AuthProvider>
      </ModalProvider>
    </ThemeProvider>
  );
}

export default App;
