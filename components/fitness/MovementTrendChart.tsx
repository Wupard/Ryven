import React from 'react';
import { Capacitor } from '@capacitor/core';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { metric } from './trainingMetrics';

export default function MovementTrendChart({ points, series, label }: {
  points: { date: string; weight?: number; max?: number }[];
  series: 'weight' | 'max';
  label: string;
}) {
  return <ResponsiveContainer width="100%" height={184} minWidth={0}>
    <LineChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
      <XAxis dataKey="date" tickFormatter={date => date.split('-').slice(1).reverse().join('.')}
        tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
      <YAxis width={46} unit=" kg" tickCount={4} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
      <Tooltip contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)', borderRadius: 12 }}
        labelStyle={{ color: 'var(--text)' }} formatter={value => [`${metric(Number(value))} kg`, label]} />
      <Line type="linear" dataKey={series} stroke="var(--mint)" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }}
        isAnimationActive={Capacitor.getPlatform() !== 'android'} />
    </LineChart>
  </ResponsiveContainer>;
}
