import { QuotesScreen } from '@/components/quotes/quotes-screen';

export default function QuotesLoading() {
  return <QuotesScreen initial={{ status: 'loading' }} />;
}
