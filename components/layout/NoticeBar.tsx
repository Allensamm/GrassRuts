export default function NoticeBar() {
  return (
    <div className="notice-bar">
      <div className="site-container flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2">
        <p>
          <strong>Independent civic platform.</strong> Not a government service.
          <span className="hidden sm:inline">
            {' '}
            In an emergency, call <strong>112</strong>.
          </span>
        </p>
        <p className="hidden md:block">Non-partisan · Free to use</p>
      </div>
    </div>
  )
}
