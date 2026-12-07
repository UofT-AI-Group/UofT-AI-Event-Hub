import React from "react";

interface MetricCardProps {
  title: string;
  value: React.ReactNode;
  description: string;
  valueClassName?: string;
}

const MetricCard = ({
  title,
  value,
  description,
  valueClassName,
}: MetricCardProps) => {
  return (
    <div className="panel metric-card">
      <dt>{title}</dt>
      <dd className={valueClassName}>{value}</dd>
      <p>{description}</p>
    </div>
  );
};

export default MetricCard;
