import { Building2, LogOut } from 'lucide-react'

export default function AgencyBar({
  name,
  department,
}: {
  name: string
  department?: string | null
}) {
  return (
    <div className="border-b border-line bg-ink text-white">
      <div className="site-container flex flex-wrap items-center justify-between gap-3 py-3">
        <p className="flex items-center gap-2.5 text-[14px]">
          <Building2 size={16} aria-hidden="true" />
          <span className="font-semibold">Agency portal</span>
          <span className="text-[#aab3bd]">
            {name}
            {department ? ` · ${department}` : ''}
          </span>
        </p>
        <form action="/api/government/auth/signout" method="POST">
          <button className="flex min-h-9 items-center gap-2 rounded-[4px] px-2 text-[14px] text-[#d5dae0] hover:bg-white/10 hover:text-white">
            <LogOut size={15} aria-hidden="true" /> Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
