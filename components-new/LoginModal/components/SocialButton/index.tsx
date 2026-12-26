import Image from "next/image";
import React from "react";

import "./styles.scss";

interface SocialButtonProps {
  variant: "google" | "github" | "twitter-new";
  onClick?: VoidFunction;
  disabled?: boolean;
}

const providerNames = {google: "Google", github: "GitHub", "twitter-new": "X"};

const SocialButton = ({variant, onClick, disabled}: SocialButtonProps) => {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={providerNames[variant]}
      className="login-button flex justify-center items-center"
      onClick={onClick}
    >
      <div className="login-button-icon flex justify-center items-center">
        <Image
          alt=""
          src={`/icons/${variant}.svg`}
          width={40}
          height={40}
          className="size-full object-contain"
        />
      </div>
    </button>
  );
};

export default SocialButton;
