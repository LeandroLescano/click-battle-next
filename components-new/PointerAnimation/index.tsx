"use client";

import Image from "next/image";

import {Prohibited} from "icons/Prohibited";

import "./styles.scss";

const PointerAnimation = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none motion-reduce:hidden"
    >
      <div className="missing-page-pointer relative w-[100px] dark:invert">
        <Image
          alt=""
          src="/img-pointer.png"
          width={100}
          height={129}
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
