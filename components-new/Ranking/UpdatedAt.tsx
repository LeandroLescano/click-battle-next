import React from "react";

// Render the same timestamp on the server, in the client and after a cache hit.
export function UpdatedAt({date}: {date: Date}) {
  const timestamp = new Date(date).toISOString();
  return (
    <time dateTime={timestamp}>
      {timestamp.slice(0, 10).split("-").reverse().join("/")}{" "}
      {timestamp.slice(11, 19)} UTC
    </time>
  );
}
