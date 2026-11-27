import { ReturnsScreen } from '@/components/returns/returns-screen';

export default function LoadingReturns() {
  return <ReturnsScreen initial={{ status: 'loading' }} />;
}
