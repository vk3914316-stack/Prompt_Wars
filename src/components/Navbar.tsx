import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, Search, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  currentView: 'landing' | 'dashboard' | 'visualizer' | 'practice' | 'coding-lab';
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  userDisplayName: string | null;
  isSigningIn: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onDismissAuthError: () => void;
  onNavigateSection: (sectionId: string) => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function Navbar({
  currentView,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  userDisplayName,
  isSigningIn,
  authError,
  onSignIn,
  onSignOut,
  onDismissAuthError,
  onNavigateSection,
}: NavbarProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isSearchOpen) {
          setIsSearchOpen(false);
        }
        if (isMobileMenuOpen) {
          setIsMobileMenuOpen(false);
        }
        if (authError) {
          onDismissAuthError();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, isMobileMenuOpen, authError, onDismissAuthError]);

  useEffect(() => {
    if (isSearchOpen) {
      const target =
        window.innerWidth >= 768
          ? desktopSearchInputRef.current
          : mobileSearchInputRef.current;
      target?.focus();
    }
  }, [isSearchOpen]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsSearchOpen(false);
  }, [currentView]);

  const handleToggleSearch = () => {
    setIsMobileMenuOpen(false);
    setIsSearchOpen((prev) => !prev);
  };

  const handleCloseSearch = () => {
    if (searchQuery) {
      onSearchChange('');
    }
    setIsSearchOpen(false);
  };

  const handleSearchFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearchSubmit();
    setIsMobileMenuOpen(false);
  };

  const handleNavClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    event.preventDefault();
    setIsMobileMenuOpen(false);
    onNavigateSection(sectionId);
  };

  const isInLearningSpace = currentView !== 'landing';
  const exploreHref = isInLearningSpace ? '#dashboard' : '#learning-space';

  return (
    <div className="sticky top-0 z-40">
      <header
        className={`border-b transition-colors duration-200 ${
          isScrolled
            ? 'border-[#E5E7EB] bg-[#FFFFFF]/92 backdrop-blur-md'
            : 'border-[#ECEEF2] bg-[#FFFFFF]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-6 px-5 sm:px-8">
          <a
            href="#top"
            onClick={(event) => handleNavClick(event, 'top')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap text-[#111827] transition-opacity duration-150 hover:opacity-80"
            aria-label="LearnMate home"
          >
            <BrandMark className="h-[22px] w-[22px] text-[#111827]" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.02em]">
              LearnMate
            </span>
          </a>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 md:flex"
          >
            <a
              href={exploreHref}
              onClick={(event) => handleNavClick(event, 'learning-space')}
              aria-current={
                isInLearningSpace && currentView !== 'coding-lab'
                  ? 'page'
                  : undefined
              }
              className={`inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-[14px] transition-colors duration-150 ${
                isInLearningSpace && currentView !== 'coding-lab'
                  ? 'font-semibold text-[#465685] underline decoration-[#465685] decoration-[1.5px] underline-offset-[6px]'
                  : 'font-medium text-[#4B5563] hover:text-[#111827] hover:underline hover:decoration-[#D1D5DB] hover:underline-offset-[6px]'
              }`}
            >
              Explore
            </a>
            <a
              href="#coding-lab"
              onClick={(event) => handleNavClick(event, 'coding-lab')}
              aria-current={currentView === 'coding-lab' ? 'page' : undefined}
              className={`inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-[14px] transition-colors duration-150 ${
                currentView === 'coding-lab'
                  ? 'font-semibold text-[#465685] underline decoration-[#465685] decoration-[1.5px] underline-offset-[6px]'
                  : 'font-medium text-[#4B5563] hover:text-[#111827] hover:underline hover:decoration-[#D1D5DB] hover:underline-offset-[6px]'
              }`}
            >
              Coding Lab
            </a>
            <a
              href="#how-it-works"
              onClick={(event) => handleNavClick(event, 'how-it-works')}
              className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-[14px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] hover:underline hover:decoration-[#D1D5DB] hover:underline-offset-[6px]"
            >
              How It Works
            </a>

            <div className="flex items-center">
              <AnimatePresence initial={false} mode="wait">
                {isSearchOpen ? (
                  <motion.form
                    key="desktop-search-open"
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    onSubmit={handleSearchFormSubmit}
                    role="search"
                    className="flex items-center rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 transition-colors focus-within:border-[#465685] focus-within:bg-[#FFFFFF]"
                  >
                    <Search
                      className="mr-2 h-3.5 w-3.5 shrink-0 text-[#6B7280]"
                      aria-hidden="true"
                    />
                    <input
                      ref={desktopSearchInputRef}
                      type="search"
                      value={searchQuery}
                      onChange={(event) => onSearchChange(event.target.value)}
                      placeholder="Search topics..."
                      aria-label="Search learning topics"
                      className="w-40 bg-transparent text-[13px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCloseSearch}
                      aria-label="Close search"
                      className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded text-[#6B7280] transition-colors duration-150 hover:bg-[#ECEEF2] hover:text-[#111827] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </motion.form>
                ) : (
                  <motion.button
                    key="desktop-search-closed"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    type="button"
                    onClick={handleToggleSearch}
                    aria-label="Open topic search"
                    aria-expanded={isSearchOpen}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#4B5563] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#111827] cursor-pointer"
                  >
                    <Search className="h-[17px] w-[17px]" aria-hidden="true" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {userDisplayName ? (
              <div className="flex items-center gap-3 shrink-0">
                <span
                  title={userDisplayName}
                  className="max-w-[120px] truncate text-[13.5px] font-medium text-[#111827]"
                >
                  {userDisplayName.split(' ')[0]}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-[13.5px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSignIn}
                className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 py-1.5 text-[13.5px] font-medium text-[#111827] transition-colors duration-150 hover:border-[#465685] hover:text-[#465685] disabled:opacity-55 cursor-pointer"
              >
                {isSigningIn ? 'Signing in...' : 'Sign In'}
              </button>
            )}
          </nav>

          {/* Mobile Controls */}
          <div className="flex items-center gap-1 md:hidden">
            <button
              type="button"
              onClick={handleToggleSearch}
              aria-label={isSearchOpen ? 'Close search' : 'Open topic search'}
              aria-expanded={isSearchOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-[#4B5563] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#111827] cursor-pointer"
            >
              {isSearchOpen ? (
                <X className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSearchOpen(false);
                setIsMobileMenuOpen((prev) => !prev);
              }}
              aria-label={
                isMobileMenuOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
              }
              aria-expanded={isMobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-[#4B5563] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#111827] cursor-pointer"
            >
              {isMobileMenuOpen ? (
                <X className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Expandable Inline Search */}
        <AnimatePresence>
          {isSearchOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="border-t border-[#ECEEF2] bg-[#FFFFFF] px-5 py-3 sm:px-8 md:hidden"
            >
              <form
                onSubmit={handleSearchFormSubmit}
                role="search"
                className="flex min-h-[44px] items-center rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-1.5 focus-within:border-[#465685] focus-within:bg-[#FFFFFF]"
              >
                <Search
                  className="mr-2.5 h-4 w-4 shrink-0 text-[#6B7280]"
                  aria-hidden="true"
                />
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(event) => onSearchChange(event.target.value)}
                  placeholder="Search topics..."
                  aria-label="Search learning topics"
                  className="w-full bg-transparent text-[14px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search query"
                    className="ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#6B7280] hover:bg-[#ECEEF2] hover:text-[#111827] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              aria-label="Mobile navigation"
              className="border-t border-[#ECEEF2] bg-[#FFFFFF] px-5 py-2 sm:px-8 md:hidden"
            >
              <div className="flex flex-col divide-y divide-[#ECEEF2]">
                <a
                  href={exploreHref}
                  onClick={(event) => handleNavClick(event, 'learning-space')}
                  aria-current={
                    isInLearningSpace && currentView !== 'coding-lab'
                      ? 'page'
                      : undefined
                  }
                  className={`flex min-h-[46px] items-center justify-between text-[15px] ${
                    isInLearningSpace && currentView !== 'coding-lab'
                      ? 'font-semibold text-[#465685]'
                      : 'font-medium text-[#111827]'
                  }`}
                >
                  <span>Explore</span>
                  {isInLearningSpace && currentView !== 'coding-lab' && (
                    <span className="font-mono text-[11.5px] font-medium text-[#465685]">
                      Current section
                    </span>
                  )}
                </a>
                <a
                  href="#coding-lab"
                  onClick={(event) => handleNavClick(event, 'coding-lab')}
                  aria-current={
                    currentView === 'coding-lab' ? 'page' : undefined
                  }
                  className={`flex min-h-[46px] items-center justify-between text-[15px] ${
                    currentView === 'coding-lab'
                      ? 'font-semibold text-[#465685]'
                      : 'font-medium text-[#111827]'
                  }`}
                >
                  <span>Coding Lab</span>
                  {currentView === 'coding-lab' && (
                    <span className="font-mono text-[11.5px] font-medium text-[#465685]">
                      Current section
                    </span>
                  )}
                </a>
                <a
                  href="#how-it-works"
                  onClick={(event) => handleNavClick(event, 'how-it-works')}
                  className="flex min-h-[46px] items-center text-[15px] font-medium text-[#111827]"
                >
                  How It Works
                </a>
                {userDisplayName ? (
                  <div className="flex min-h-[46px] items-center justify-between gap-3">
                    <span className="truncate text-[14px] font-medium text-[#111827]">
                      Signed in as {userDisplayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onSignOut();
                      }}
                      className="shrink-0 text-[14px] font-medium text-[#465685] cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onSignIn();
                    }}
                    className="flex min-h-[46px] items-center text-left text-[15px] font-medium text-[#465685] disabled:opacity-55 cursor-pointer"
                  >
                    {isSigningIn ? 'Signing in...' : 'Sign In with Google'}
                  </button>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Quiet Inline Auth Feedback Banner */}
      <AnimatePresence>
        {authError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            role="alert"
            aria-live="assertive"
            className="border-b border-[#E5E7EB] bg-[#F8F9FB]"
          >
            <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-4 px-5 py-2.5 sm:px-8">
              <p className="text-[13px] leading-[1.5] text-[#4B5563]">
                {authError}
              </p>
              <button
                type="button"
                onClick={onDismissAuthError}
                aria-label="Dismiss sign-in message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#6B7280] transition-colors duration-150 hover:bg-[#ECEEF2] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
