import React from "react";

interface StatusNoticeProps {
  type: "info" | "error";
  title: string;
  description: string;
}

const StatusNotice = ({ type, title, description }: StatusNoticeProps) => {
  return (
    <div
      className={`notice notice-${type}`}
      role={type === "error" ? "alert" : undefined}
    >
      {type === "info" && (
        <span className="notice-icon" aria-hidden="true">
          i
        </span>
      )}
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
  );
};

export default StatusNotice;
