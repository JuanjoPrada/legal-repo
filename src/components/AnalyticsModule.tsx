import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, Scale, MapPin, AlertCircle } from 'lucide-react';
import { cn, apiFetch } from '../lib/utils';

export function AnalyticsModule() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/analytics')
      .then(res => res.json())
      .then(data => {
        setData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const totalCases = data.reduce((acc, curr) => acc + curr.total, 0);
  const totalEstimados = data.reduce((acc, curr) => acc + curr.estimado, 0);
  const successRate = totalCases > 0 ? ((totalEstimados / totalCases) * 100).toFixed(1) : 0;

  const COLORS = ['#10b981', '#ef4444', '#f59e0b']; // Emerald, Red, Amber

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto p-8 gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Legal Analytics</h1>
        <p className="text-slate-500 text-sm">Dashboard territorial de rentabilidad y probabilidad de éxito.</p>
      </header>

      {loading ? (
        <div className="grid grid-cols-3 gap-6">
          <div className="h-32 skeleton rounded-lg"></div>
          <div className="h-32 skeleton rounded-lg"></div>
          <div className="h-32 skeleton rounded-lg"></div>
          <div className="col-span-2 h-96 skeleton rounded-lg"></div>
          <div className="col-span-1 h-96 skeleton rounded-lg"></div>
        </div>
      ) : data.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-4">
          <AlertCircle className="w-12 h-12 text-slate-300" />
          <p>No hay suficientes datos en el repositorio para generar analíticas.</p>
        </div>
      ) : (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4 shadow-sm">
              <div className="flex items-center gap-3 text-slate-500">
                <Scale className="w-5 h-5 text-blue-500" />
                <span className="text-sm font-medium uppercase tracking-wider">Total Resoluciones</span>
              </div>
              <div className="text-4xl font-display font-bold text-slate-900">{totalCases}</div>
            </div>
            
            <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4 shadow-sm">
              <div className="flex items-center gap-3 text-slate-500">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
                <span className="text-sm font-medium uppercase tracking-wider">Tasa de Éxito Global</span>
              </div>
              <div className="flex items-end gap-2">
                <div className="text-4xl font-display font-bold text-emerald-600">{successRate}%</div>
                <span className="text-sm text-slate-400 mb-1 font-medium">Estimados</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4 shadow-sm">
              <div className="flex items-center gap-3 text-slate-500">
                <MapPin className="w-5 h-5 text-amber-500" />
                <span className="text-sm font-medium uppercase tracking-wider">Plazas Activas</span>
              </div>
              <div className="text-4xl font-display font-bold text-slate-900">{data.length}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="col-span-2 bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-6 shadow-sm">
              <h3 className="text-lg font-medium text-slate-900">Resultados por Plaza (Juzgado)</h3>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data}
                    margin={{ top: 20, right: 30, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="court" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px', color: '#0f172a', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      itemStyle={{ fontSize: '14px' }}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    <Bar dataKey="estimado" name="Estimado" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                    <Bar dataKey="parcial" name="Parcial" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="desestimado" name="Desestimado" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="col-span-1 bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-6 shadow-sm">
              <h3 className="text-lg font-medium text-slate-900">Distribución Global</h3>
              <div className="h-80 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Estimado', value: totalEstimados },
                        { name: 'Desestimado', value: data.reduce((acc, curr) => acc + curr.desestimado, 0) },
                        { name: 'Parcial', value: data.reduce((acc, curr) => acc + curr.parcial, 0) },
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={80}
                      outerRadius={110}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      {data.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px', color: '#0f172a', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      itemStyle={{ fontSize: '14px' }}
                    />
                    <Legend verticalAlign="bottom" height={36} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
