import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';

interface HeroSectionProps {
  onStartLearning: () => void;
  onExploreHowItWorks: () => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HeroSection({
  onStartLearning,
  onExploreHowItWorks,
}: HeroSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="hero-heading"
      className="bg-[#FFFFFF] pt-20 pb-24 sm:pt-28 sm:pb-28 lg:pt-36 lg:pb-32"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <div className="max-w-[700px]">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: EASE_OUT }}
            className="font-mono text-[13px] font-medium tracking-[-0.01em] text-[#465685]"
          >
            Teach, Don&apos;t Tell.
          </motion.p>

          <motion.h1
            id="hero-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.05, ease: EASE_OUT }}
            className="mt-5 font-display text-[clamp(2.25rem,4.6vw,3.625rem)] font-semibold leading-[1.09] tracking-[-0.03em] text-[#111827]"
          >
            Understand concepts. Don&apos;t memorize answers.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.1, ease: EASE_OUT }}
            className="mt-6 max-w-[56ch] text-[17px] leading-[1.65] text-[#4B5563] sm:text-[18px]"
          >
            An AI-powered learning companion that helps you think, explore, and
            understand concepts through guided practice.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.15, ease: EASE_OUT }}
            className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4"
          >
            <button
              type="button"
              onClick={onStartLearning}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-[#465685] px-5 py-2.5 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#37456E] active:translate-y-[0.5px] whitespace-nowrap cursor-pointer"
            >
              Start Learning
            </button>

            <a
              href="#how-it-works"
              onClick={(event) => {
                event.preventDefault();
                onExploreHowItWorks();
              }}
              className="group inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:text-[#465685] whitespace-nowrap"
            >
              <span>Explore how it works</span>
              <ArrowRight
                className="h-4 w-4 text-[#6B7280] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#465685]"
                aria-hidden="true"
              />
            </a>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
