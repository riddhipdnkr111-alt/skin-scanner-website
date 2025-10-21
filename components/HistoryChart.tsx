
import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ScanHistoryItem } from '../types';

interface HistoryChartProps {
  data: ScanHistoryItem[];
}

const HistoryChart: React.FC<HistoryChartProps> = ({ data }) => {
  const chartData = data.map(item => ({
    date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    acne: item.analysis.acne.score,
    wrinkles: item.analysis.wrinkles.score,
    pores: item.analysis.pores.score,
  })).reverse();

  return (
    <div className="w-full h-80 bg-white p-4 rounded-lg shadow-md">
      <ResponsiveContainer>
        <LineChart
          data={chartData}
          margin={{
            top: 5, right: 30, left: 0, bottom: 5,
          }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis domain={[1, 10]} reversed={true} label={{ value: 'Score (1 is best)', angle: -90, position: 'insideLeft' }} />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="acne" stroke="#8884d8" activeDot={{ r: 8 }} />
          <Line type="monotone" dataKey="wrinkles" stroke="#82ca9d" />
          <Line type="monotone" dataKey="pores" stroke="#ffc658" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default HistoryChart;
