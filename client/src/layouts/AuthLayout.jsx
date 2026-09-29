import { Outlet } from 'react-router-dom';
import BrandShell from '../components/brand/BrandShell';
import BrandCard from '../components/brand/BrandCard';
import ToastContainer from '../components/ui/Toast.jsx';

/**
 * Auth layout: the branded shell plus a card, shared by the sign-in, forgot
 * password and reset password pages.
 *
 * The shell is defined here and nowhere else in this route tree, so a page can
 * never end up nesting a second full-screen background inside this one. The
 * support-letter verification page is deliberately routed outside this layout
 * because it renders its own shell.
 */
export default function AuthLayout() {
  return (
    <>
      <BrandShell showSignInLink={false}>
        <BrandCard>
          <Outlet />
        </BrandCard>
      </BrandShell>
      <ToastContainer />
    </>
  );
}
