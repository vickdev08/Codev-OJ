import { App } from '@/components/app';
export default async function Page({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params;
  return <App initialPath={'/' + view.join('/')} />;
}
