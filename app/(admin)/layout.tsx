import { requireAdmin } from '@/lib/auth'
import { AdminSidebar } from '@/components/layout/AdminSidebar'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { profile } = await requireAdmin()

  return (
    <div className="flex min-h-screen bg-dark">
      <AdminSidebar
        userName={profile.full_name}
        email={profile.email}
      />
      <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
    </div>
  )
}
