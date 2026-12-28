import type {ReactNode} from "react";

import "./styles.scss";

export function RankingFrame({children}: {children: ReactNode}) {
  return (
    <main className="ranking-page min-h-dvh px-[min(1.25rem,6.25vw)] py-6 md:px-8 md:py-8">
      <section className="ranking-body relative mx-auto flex h-[calc(100dvh-3rem)] min-h-[34rem] w-full max-w-[96rem] flex-col gap-5 md:h-[calc(100dvh-4rem)] md:min-h-[44rem]">
        {children}
      </section>
    </main>
  );
}
