import { BrandMark } from './BrandMark';

interface FooterProps {
  onNavigateSection: (sectionId: string) => void;
}

export function Footer({ onNavigateSection }: FooterProps) {
  const handleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    event.preventDefault();
    onNavigateSection(sectionId);
  };

  return (
    <footer className="border-t border-[#ECEEF2] bg-[#F8F9FB]">
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-8 sm:py-14">
        <div className="flex flex-col justify-between gap-8 sm:flex-row sm:items-start">
          <div className="max-w-[340px]">
            <a
              href="#top"
              onClick={(event) => handleLinkClick(event, 'top')}
              className="inline-flex min-h-[40px] items-center gap-2.5 text-[#111827] transition-opacity duration-150 hover:opacity-80"
              aria-label="Back to top of LearnMate"
            >
              <BrandMark className="h-5 w-5 text-[#111827]" />
              <span className="font-display text-[16px] font-semibold tracking-[-0.02em]">
                LearnMate
              </span>
            </a>
            <p className="mt-2.5 text-[14px] leading-[1.6] text-[#4B5563]">
              An AI-powered learning companion built on the philosophy of Teach,
              Don&apos;t Tell.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-7 gap-y-2 text-[14px] font-medium text-[#4B5563]"
          >
            <a
              href="#learning-space"
              onClick={(event) => handleLinkClick(event, 'learning-space')}
              className="inline-flex min-h-[44px] items-center transition-colors duration-150 hover:text-[#111827]"
            >
              Explore
            </a>
            <a
              href="#how-it-works"
              onClick={(event) => handleLinkClick(event, 'how-it-works')}
              className="inline-flex min-h-[44px] items-center transition-colors duration-150 hover:text-[#111827]"
            >
              About
            </a>
          </nav>
        </div>

        <div className="mt-10 border-t border-[#ECEEF2] pt-6">
          <p className="text-[13px] text-[#6B7280]">
            &copy; {new Date().getFullYear()} LearnMate. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
