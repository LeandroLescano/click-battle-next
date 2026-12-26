"use client";
import React, {useEffect, useState} from "react";
import {ProgressBar} from "react-bootstrap";

import {UpdatedAt} from "components-new/Ranking/UpdatedAt";

interface UpdatedTimeProps {
  text: string;
  date: Date;
}

const UpdatedTime = ({text, date}: UpdatedTimeProps) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const updatedAt = new Date(date).getTime();
    const tick = () =>
      setProgress(Math.min(3600, Math.max(0, (Date.now() - updatedAt) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [date]);

  return (
    <div className="d-flex flex-column">
      <span>
        {text} <UpdatedAt date={date} />
      </span>
      <ProgressBar now={progress} max={3600} animated />
    </div>
  );
};

export default UpdatedTime;
