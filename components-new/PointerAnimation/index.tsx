"use client";

import Image from "next/image";
import {useEffect, useRef} from "react";

import {Prohibited} from "icons/Prohibited";

import "./styles.scss";

const PointerAnimation = () => {
  const cursor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = cursor.current;
    if (!target) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    const move = () => {
      const x = Math.floor(
        Math.random() * Math.max(0, window.innerWidth - 100)
      );
      const y = Math.floor(
        Math.random() * Math.max(0, window.innerHeight - 140)
      );
      target.style.transform = "translate(" + x + "px," + y + "px)";
    };
    const pause = () => {
      window.clearInterval(timer);
      target.removeAttribute("data-active");
    };
    const sync = () => {
      pause();
      if (motion.matches || document.hidden) return;
      move();
      target.dataset.active = "true";
      timer = window.setInterval(move, 1500);
    };
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      pause();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none motion-reduce:hidden"
    >
      <div
        ref={cursor}
        className="missing-page-pointer relative w-[100px] dark:invert"
      >
        <Image
          alt=""
          src="/img-pointer.png"
          width={100}
          height={140}
          className="select-none"
        />
        <div className="icon-container absolute -left-1 -top-5">
          <Prohibited />
        </div>
      </div>
    </div>
  );
};
export default PointerAnimation;
