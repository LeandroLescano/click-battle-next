"use client";
import {IconProp} from "@fortawesome/fontawesome-svg-core";
import {faBan} from "@fortawesome/free-solid-svg-icons";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {clsx} from "clsx";
import {motion} from "framer-motion";
import React, {useEffect, useState} from "react";

// Utils
import {timeout} from "utils/timeout";

const PointerAnimation = () => {
  const [clicked, setClicked] = useState(false);
  const [position, setPosition] = useState({
    x: 30,
    y: 30
  });

  const MINUTE_MS = 1500;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const interval = setInterval(() => {
      pointerAnimation();
    }, MINUTE_MS);
    return () => clearInterval(interval);
  }, []);

  const pointerAnimation = async () => {
    setPosition(getRandomPosition());
    await timeout(500);
    setClicked(true);
    await timeout(200);
    setClicked(false);
    await timeout(1000);
  };

  const getRandomPosition = () => {
    if (typeof window !== "undefined") {
      return {
        x: Math.floor(Math.random() * (window.innerWidth - 100)),
        y: Math.floor(Math.random() * (window.innerHeight - 140))
      };
    } else {
      return {
        x: 30,
        y: 30
      };
    }
  };

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none motion-reduce:hidden"
    >
      <motion.div
        animate={{x: position.x, y: position.y}}
        transition={{duration: 0.4}}
      >
        <img
          alt=""
          src={"/img-pointer.png"}
          width={100}
          height={140}
          className={clsx("select-none opacity-100 transition dark:invert", {
            "scale-75": clicked
          })}
        />
        <div className="icon-container relative right-1 -top-40 -z-10">
          <FontAwesomeIcon
            icon={faBan as IconProp}
            height={600}
            size="5x"
            className={clsx("opacity-0 transition dark:invert", {
              "opacity-50": clicked
            })}
          />
        </div>
      </motion.div>
    </div>
  );
};

export default PointerAnimation;
