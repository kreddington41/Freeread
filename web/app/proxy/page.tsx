import { redirect } from 'next/navigation'

export default function ProxyPage({ searchParams }: { searchParams: { url?: string } }) {
  const url = searchParams.url
  if (!url) redirect('/')
  redirect(`/api/proxy?url=${encodeURIComponent(url)}`)
}
