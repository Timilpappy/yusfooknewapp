import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Landmark,
  PiggyBank,
  Printer,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SelectField,
  SkeletonRows,
  StatusText,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, formatNumber } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type {
  Circle,
  Contribution,
  CoopTransaction,
  Loan,
  LoanRepaymentSchedule,
  Payout,
  SavingsAccount,
} from '../../types/database';

const STATUS_COLORS: Record<string, string> = {
  active: 'hsl(var(--success))',
  completed: 'hsl(var(--info))',
  paused: 'hsl(var(--warning))',
};

const TX_LABELS: Record<string, string> = {
  deposit: 'Savings',
  withdrawal: 'Withdrawal',
  loan_disbursement: 'Loan',
  loan_repayment: 'Loan Repayment',
};

export function YuscoopDashboard({ onNavigate }: { onNavigate: (route: string) => void }) {
  const [loading, setLoading] = useState(true);
  const [circleFilter, setCircleFilter] = useState('all');

  const [circles, setCircles] = useState<Circle[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [savings, setSavings] = useState<SavingsAccount[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [transactions, setTransactions] = useState<CoopTransaction[]>([]);
  const [revokedPlots, setRevokedPlots] = useState(0);
  const [schedule, setSchedule] = useState<LoanRepaymentSchedule[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const [
        circlesRes,
        membersRes,
        contribRes,
        payoutsRes,
        savingsRes,
        loansRes,
        txRes,
        revokedRes,
        schedRes,
      ] = await Promise.all([
        supabase.from('circles').select('*'),
        supabase.from('circle_members').select('*', { count: 'exact', head: true }),
        supabase
          .from('contributions')
          .select('*, member:circle_members(*), circle:circles(*)')
          .order('contribution_date', { ascending: false }),
        supabase.from('payouts').select('amount, status'),
        supabase.from('savings').select('*'),
        supabase.from('loans').select('*').order('created_at', { ascending: false }),
        supabase.from('coop_transactions').select('*').order('transaction_date', { ascending: false }),
        supabase.from('plots').select('*', { count: 'exact', head: true }).eq('status', 'revoked'),
        supabase.from('loan_repayment_schedule').select('*'),
      ]);

      if (!active) return;
      setCircles((circlesRes.data as Circle[]) || []);
      setMemberCount(membersRes.count ?? 0);
      setContributions((contribRes.data as Contribution[]) || []);
      setPayouts((payoutsRes.data as Payout[]) || []);
      setSavings((savingsRes.data as SavingsAccount[]) || []);
      setLoans((loansRes.data as Loan[]) || []);
      setTransactions((txRes.data as CoopTransaction[]) || []);
      setRevokedPlots(revokedRes.count ?? 0);
      setSchedule((schedRes.data as LoanRepaymentSchedule[]) || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredCircles = useMemo(() => {
    if (circleFilter === 'all') return circles;
    return circles.filter((c) => c.status === circleFilter);
  }, [circles, circleFilter]);

  const filteredCircleIds = useMemo(
    () => new Set(filteredCircles.map((c) => c.id)),
    [filteredCircles]
  );

  const metrics = useMemo(() => {
    const totalSavings = savings.reduce((sum, s) => sum + Number(s.balance || 0), 0);
    const totalLoans = loans.reduce(
      (sum, l) => sum + Number(l.total_repayment || l.amount || 0),
      0
    );
    const repayments = loans.reduce((sum, l) => sum + Number(l.amount_repaid || 0), 0);
    const outstandingLoans = Math.max(0, totalLoans - repayments);

    const activeLoans = loans.filter(
      (l) =>
        ['approved', 'disbursed', 'defaulted'].includes(l.status) &&
        Number(l.total_repayment || l.amount) > Number(l.amount_repaid || 0)
    ).length;
    const completedLoans = loans.filter((l) =>
      ['completed', 'repaid'].includes(l.status)
    ).length;
    const defaulted = loans.filter((l) => l.status === 'defaulted');
    const defaultedLoans = defaulted.length;
    const totalDefaultAmount = defaulted.reduce(
      (sum, l) =>
        sum + Math.max(0, Number(l.total_repayment || l.amount) - Number(l.amount_repaid || 0)),
      0
    );

    const today = new Date().toISOString().slice(0, 10);
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const paymentsDueToday = schedule.filter(
      (s) => s.due_date === today && Number(s.remaining_amount) > 0
    ).length;
    const upcomingPayments = schedule.filter((s) => {
      if (s.due_date <= today || Number(s.remaining_amount) <= 0) return false;
      return new Date(`${s.due_date}T12:00:00`) <= sevenDaysLater;
    }).length;
    const overdue = schedule.filter(
      (s) => s.due_date < today && Number(s.remaining_amount) > 0
    );
    const overduePayments = overdue.length;
    const overdueAmount = overdue.reduce(
      (sum, s) => sum + Number(s.remaining_amount || 0),
      0
    );

    return {
      totalSavings,
      totalLoans,
      repayments,
      outstandingLoans,
      activeLoans,
      completedLoans,
      defaultedLoans,
      totalDefaultAmount,
      paymentsDueToday,
      upcomingPayments,
      overduePayments,
      overdueAmount,
    };
  }, [savings, loans, schedule]);

  const contribTrend = useMemo(() => {
    const now = new Date();
    const list: { month: string; amount: number }[] = [];
    const relevant =
      circleFilter === 'all'
        ? contributions
        : contributions.filter((c) => filteredCircleIds.has(c.circle_id));

    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = dt.toLocaleDateString('en-GB', { month: 'short' });
      const amount = relevant
        .filter((c) => {
          const cd = new Date(c.contribution_date);
          return cd.getMonth() === dt.getMonth() && cd.getFullYear() === dt.getFullYear();
        })
        .reduce((sum, c) => sum + Number(c.amount || 0), 0);
      list.push({ month: label, amount });
    }
    return list;
  }, [contributions, circleFilter, filteredCircleIds]);

  const circleStatusDist = useMemo(() => {
    const active = circles.filter((c) => c.status === 'active').length;
    const completed = circles.filter((c) => c.status === 'completed').length;
    const paused = circles.filter((c) => c.status === 'paused').length;
    return [
      { name: 'Active', value: active },
      { name: 'Completed', value: completed },
      { name: 'Paused', value: paused },
    ];
  }, [circles]);

  const savingsVsLoans = useMemo(
    () => [
      { name: 'Savings', value: metrics.totalSavings },
      { name: 'Loans', value: metrics.totalLoans },
      { name: 'Repayments', value: metrics.repayments },
    ],
    [metrics]
  );

  const pendingActivities = useMemo(
    () => [
      {
        label: 'Pending Loans',
        value: loans.filter((l) => l.status === 'pending').length,
        href: '/yuscoop/loans',
      },
      {
        label: 'Pending Contributions',
        value: contributions.filter((c) => c.status === 'pending').length,
        href: '/yuscoop/contributions',
      },
      {
        label: 'Pending Payouts',
        value: payouts.filter((p) => p.status === 'pending').length,
        href: '/yuscoop/payouts',
      },
    ],
    [loans, contributions, payouts]
  );

  const recentSavingsTx = useMemo(
    () => transactions.filter((t) => t.transaction_type === 'deposit').slice(0, 5),
    [transactions]
  );
  const recentLoanTx = useMemo(
    () => transactions.filter((t) => t.transaction_type === 'loan_disbursement').slice(0, 5),
    [transactions]
  );
  const recentRepayTx = useMemo(
    () => transactions.filter((t) => t.transaction_type === 'loan_repayment').slice(0, 5),
    [transactions]
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Yuscoop Dashboard</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Loading co-operative financial metrics...
          </p>
        </div>
        <SkeletonRows rows={6} />
      </div>
    );
  }

  const primaryKpis = [
    { label: 'Total Members', value: formatNumber(memberCount), icon: Users },
    { label: 'Total Savings', value: formatNaira(metrics.totalSavings), icon: PiggyBank },
    { label: 'Total Loans', value: formatNaira(metrics.totalLoans), icon: Landmark },
    { label: 'Loan Repayments', value: formatNaira(metrics.repayments), icon: TrendingUp },
    {
      label: 'Outstanding Loans',
      value: formatNaira(metrics.outstandingLoans),
      icon: Wallet,
    },
    { label: 'Transactions', value: formatNumber(transactions.length), icon: ArrowLeftRight },
    { label: 'Revoked Plots', value: formatNumber(revokedPlots), icon: Ban },
  ];

  const loanHealthKpis = [
    { label: 'Active Loans', value: formatNumber(metrics.activeLoans), icon: TrendingUp },
    { label: 'Completed Loans', value: formatNumber(metrics.completedLoans), icon: CheckCircle2 },
    { label: 'Payments Due Today', value: formatNumber(metrics.paymentsDueToday), icon: Clock },
    {
      label: 'Upcoming Payments (7d)',
      value: formatNumber(metrics.upcomingPayments),
      icon: CalendarClock,
    },
    {
      label: 'Overdue Payments',
      value: formatNumber(metrics.overduePayments),
      icon: AlertTriangle,
    },
    {
      label: 'Overdue Amount',
      value: formatNaira(metrics.overdueAmount),
      icon: AlertTriangle,
    },
    { label: 'Defaulted Loans', value: formatNumber(metrics.defaultedLoans), icon: AlertTriangle },
    {
      label: 'Total Default Amount',
      value: formatNaira(metrics.totalDefaultAmount),
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Yuscoop Dashboard</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Live overview of members, savings, loans and financial activity.
          </p>
        </div>
        <div className="no-print flex items-center gap-3">
          <SelectField
            value={circleFilter}
            onChange={(e) => setCircleFilter(e.target.value)}
            className="w-44"
            aria-label="Filter circles by status"
          >
            <option value="all">All Circles</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="paused">Paused</option>
          </SelectField>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {primaryKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-center justify-between p-4">
                <div className="min-w-0">
                  <p className="truncate text-xs text-[hsl(var(--muted-foreground))]">
                    {kpi.label}
                  </p>
                  <p className="mt-1 truncate text-lg font-bold tabular-nums">{kpi.value}</p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))]">
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Loan & Schedule Health KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loanHealthKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-center justify-between p-4">
                <div className="min-w-0">
                  <p className="truncate text-xs text-[hsl(var(--muted-foreground))]">
                    {kpi.label}
                  </p>
                  <p className="mt-1 truncate text-lg font-bold tabular-nums">{kpi.value}</p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Contributions Trend</CardTitle>
            <CardDescription>Last 6 months across selected circles</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={contribTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="contribGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'hsl(var(--popover))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(v) => [formatNaira(Number(v)), 'Contributions']}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="hsl(var(--chart-1))"
                  strokeWidth={2.5}
                  fill="url(#contribGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Circle Status</CardTitle>
            <CardDescription>Distribution across {circles.length} circles</CardDescription>
          </CardHeader>
          <CardContent>
            {circles.length === 0 ? (
              <EmptyState
                title="No circles yet"
                description="Create a co-operative circle to view distribution."
                action={
                  <Button size="sm" onClick={() => onNavigate('/yuscoop/circles')}>
                    Go to Circles
                  </Button>
                }
              />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={circleStatusDist}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {circleStatusDist.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={STATUS_COLORS[entry.name.toLowerCase()] || 'hsl(var(--muted))'}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Savings vs Loans & Recent Feeds */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Savings vs Loans</CardTitle>
            <CardDescription>Recorded NGN totals</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={savingsVsLoans} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: 'hsl(var(--popover))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(v) => formatNaira(Number(v))}
                />
                <Bar dataKey="value" fill="hsl(var(--chart-2))" radius={[6, 6, 0, 0]} barSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <FeedCard
          title="Recent Savings"
          items={recentSavingsTx}
          emptyLabel="No savings deposits recorded yet."
          onViewAll={() => onNavigate('/yuscoop/savings')}
        />

        <FeedCard
          title="Recent Loans"
          items={recentLoanTx}
          emptyLabel="No loan disbursements recorded yet."
          onViewAll={() => onNavigate('/yuscoop/loans')}
        />
      </div>

      {/* Activity & Repayments Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <FeedCard
          title="Recent Loan Repayments"
          items={recentRepayTx}
          emptyLabel="No loan repayments recorded yet."
          onViewAll={() => onNavigate('/yuscoop/repayments')}
        />

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest co-operative financial activity</CardDescription>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/yuscoop/transactions')}
              className="text-xs font-medium text-[hsl(var(--primary))] hover:underline cursor-pointer"
            >
              View all
            </button>
          </CardHeader>
          <CardContent>
            {transactions.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                description="Deposits, withdrawals, and loan entries will appear here."
                action={
                  <Button size="sm" onClick={() => onNavigate('/yuscoop/transactions')}>
                    Record Transaction
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-[hsl(var(--border))]">
                {transactions.slice(0, 6).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{tx.member_name}</p>
                      <p className="truncate text-xs text-[hsl(var(--muted-foreground))]">
                        {TX_LABELS[tx.transaction_type] || tx.transaction_type} ·{' '}
                        {formatDate(tx.transaction_date)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold tabular-nums">{formatNaira(tx.amount)}</p>
                      <StatusText status={tx.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pending Activities & Recent Contributions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Pending Activities</CardTitle>
            <CardDescription>Items requiring review or confirmation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingActivities.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.href)}
                className="flex w-full items-center justify-between rounded-lg border border-[hsl(var(--border))] px-3.5 py-2.5 text-left transition-colors hover:bg-[hsl(var(--muted))] cursor-pointer"
              >
                <span className="text-sm font-medium">{item.label}</span>
                <span
                  className={`font-mono-num text-sm font-bold ${
                    item.value > 0
                      ? 'text-[hsl(var(--warning))]'
                      : 'text-[hsl(var(--muted-foreground))]'
                  }`}
                >
                  {item.value}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Contributions</CardTitle>
              <CardDescription>Latest circle member contributions</CardDescription>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/yuscoop/contributions')}
              className="text-xs font-medium text-[hsl(var(--primary))] hover:underline cursor-pointer"
            >
              Manage contributions
            </button>
          </CardHeader>
          <CardContent>
            {contributions.length === 0 ? (
              <EmptyState
                title="No contributions yet"
                description="Record circle contributions to track cycle progress."
                action={
                  <Button size="sm" onClick={() => onNavigate('/yuscoop/contributions')}>
                    Record Contribution
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                      <th className="pb-2 font-medium">Member</th>
                      <th className="pb-2 font-medium">Circle</th>
                      <th className="pb-2 font-medium">Date</th>
                      <th className="pb-2 text-right font-medium">Amount</th>
                      <th className="pb-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[hsl(var(--border))]">
                    {contributions.slice(0, 6).map((c) => (
                      <tr key={c.id} className="hover:bg-[hsl(var(--muted)/0.5)]">
                        <td className="py-2.5 font-medium">{c.member?.full_name || '—'}</td>
                        <td className="py-2.5 text-[hsl(var(--muted-foreground))]">
                          {c.circle?.name || '—'}
                        </td>
                        <td className="py-2.5 text-[hsl(var(--muted-foreground))] tabular-nums">
                          {formatDate(c.contribution_date)}
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">
                          {formatNaira(c.amount)}
                        </td>
                        <td className="py-2.5 text-right">
                          <StatusText status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FeedCard({
  title,
  items,
  emptyLabel,
  onViewAll,
}: {
  title: string;
  items: CoopTransaction[];
  emptyLabel: string;
  onViewAll: () => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-medium text-[hsl(var(--primary))] hover:underline cursor-pointer"
        >
          View all
        </button>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">
            {emptyLabel}
          </p>
        ) : (
          <div className="divide-y divide-[hsl(var(--border))]">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.member_name}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {formatDate(item.transaction_date)}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatNaira(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
