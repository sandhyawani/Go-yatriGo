        </Link>
      ) : (
        <Link to="/" className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-brand flex items-center justify-center shadow-md shadow-brand-600/10 overflow-hidden shrink-0">
            <span className="relative z-10 text-white font-bold text-xs tracking-tighter">
              GY
            </span>
          </div>
          <span className="text-[15px] sm:text-[17px] font-bold tracking-tight text-text-primary truncate font-heading">
            Go YatriGo
          </span>
        </Link>
      )}

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          onClick={() => setIsSearchOpen(true)}
          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg hover:bg-background text-text-muted transition-colors"
          aria-label="Search"
        >
          <ICONS.Search className="w-[18px] h-[18px]" />
        </button>
        {user && (
          <>
            <Link
              to="/social/journeys"
              aria-label="Journey Hub"
              className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg hover:bg-background transition-colors ${
                location.pathname.startsWith("/social/journeys")
                  ? "text-brand"
                  : "text-text-muted"
              }`}
            >
              <ICONS.BookOpen className="w-[18px] h-[18px]" />
            </Link>
            <button
              onClick={() => setShowNotifPanel((prev) => !prev)}
              className="bell-btn relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg hover:bg-background text-text-muted transition-colors"
              aria-label="Notifications"
            >
              <ICONS.Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-3.5 px-0.5 text-[9px] font-extrabold flex items-center justify-center bg-rose-500 text-white rounded-full ring-2 ring-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            <Link
              to="/settings"
              aria-label="Settings"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg hover:bg-background text-text-muted transition-colors"
            >
              <ICONS.Settings className="w-[18px] h-[18px]" />
            </Link>
          </>
        )}
      </div>
    </div>
  );
};

export default React.memo(MobileTopHeader);
