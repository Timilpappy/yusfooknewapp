import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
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
  SkeletonRows,
  StatusText,
  useToast,
} from '../../components/ui/Primitives';
import { exportToCsv, formatDate, formatNaira, formatNumber, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type {
  Circle,
  CircleMember,
  Contribution,
  CoopTransaction,
  Loan,
  Payout,
  SavingsAccount,
} from '../../types/database';

const PIE_COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-4))'];

function formatPdfNaira(value: number | string | null | undefined): string {
  const num = Number(value) || 0;
  return `NGN ${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(num)}`;
}

type ExportDataset = 'full' | 'circles' | 'savings' | 'loans';

export function ReportsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [savings, setSavings] = useState<SavingsAccount[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [transactions, setTransactions] = useState<CoopTransaction[]>([]);

  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const [cRes, mRes, ctRes, pRes, sRes, lRes, txRes] = await Promise.all([
        supabase.from('circles').select('*'),
        supabase.from('circle_members').select('*'),
        supabase.from('contributions').select('*'),
        supabase.from('payouts').select('*'),
        supabase.from('savings').select('*').order('balance', { ascending: false }),
        supabase.from('loans').select('*').order('created_at', { ascending: false }),
        supabase.from('coop_transactions').select('*').order('transaction_date', { ascending: false }),
      ]);
      if (!active) return;
      setCircles((cRes.data as Circle[]) || []);
      setMembers((mRes.data as CircleMember[]) || []);
      setContributions((ctRes.data as Contribution[]) || []);
      setPayouts((pRes.data as Payout[]) || []);
      setSavings((sRes.data as SavingsAccount[]) || []);
      setLoans((lRes.data as Loan[]) || []);
      setTransactions((txRes.data as CoopTransaction[]) || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!exportOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [exportOpen]);

  const circlePerformance = useMemo(
    () =>
      circles.map((c) => {
        const memCount = members.filter((m) => m.circle_id === c.id).length;
        const contribTotal = contributions
          .filter((ct) => ct.circle_id === c.id && ct.status === 'completed')
          .reduce((sum, ct) => sum + Number(ct.amount || 0), 0);
        const payoutTotal = payouts
          .filter((p) => p.circle_id === c.id && p.status === 'completed')
          .reduce((sum, p) => sum + Number(p.amount || 0), 0);
        return {
          id: c.id,
          name: c.name,
          status: c.status,
          members: memCount,
          contributions: contribTotal,
          payouts: payoutTotal,
          netPool: contribTotal - payoutTotal,
        };
      }),
    [circles, members, contributions, payouts]
  );

  const financialTotals = useMemo(() => {
    const totalContributions = circlePerformance.reduce((sum, r) => sum + r.contributions, 0);
    const totalPayouts = circlePerformance.reduce((sum, r) => sum + r.payouts, 0);
    const totalSavings = savings.reduce((sum, s) => sum + Number(s.balance || 0), 0);
    const totalLoanDisbursed = loans.reduce((sum, l) => sum + Number(l.amount || 0), 0);
    const totalLoanRepayable = loans.reduce(
      (sum, l) => sum + Number(l.total_repayment || l.amount || 0),
      0
    );
    const totalLoanRepaid = loans.reduce((sum, l) => sum + Number(l.amount_repaid || 0), 0);
    const outstandingLoans = Math.max(0, totalLoanRepayable - totalLoanRepaid);

    return {
      totalContributions,
      totalPayouts,
      totalSavings,
      totalLoanDisbursed,
      totalLoanRepayable,
      totalLoanRepaid,
      outstandingLoans,
    };
  }, [circlePerformance, savings, loans]);

  const savingsByType = useMemo(() => {
    const types = ['flexible', 'fixed', 'target'] as const;
    return types.map((t) => ({
      name: t.charAt(0).toUpperCase() + t.slice(1),
      value: savings
        .filter((s) => s.savings_type === t)
        .reduce((sum, s) => sum + Number(s.balance || 0), 0),
    }));
  }, [savings]);

  const loansByStatus = useMemo(() => {
    const statuses = ['pending', 'approved', 'disbursed', 'completed', 'defaulted'] as const;
    return statuses.map((st) => ({
      status: st.charAt(0).toUpperCase() + st.slice(1),
      count: loans.filter((l) => l.status === st).length,
    }));
  }, [loans]);

  const handleExportCsv = (dataset: ExportDataset) => {
    const dateStamp = toISODate();
    setExportOpen(false);

    if (dataset === 'circles') {
      exportToCsv(
        `yuscoop-circle-performance-${dateStamp}.csv`,
        ['Circle Name', 'Status', 'Members', 'Contributions (NGN)', 'Payouts (NGN)', 'Net Pool (NGN)'],
        circlePerformance.map((r) => [
          r.name,
          r.status,
          r.members,
          r.contributions,
          r.payouts,
          r.netPool,
        ])
      );
      toast.success('Circle performance CSV downloaded.');
      return;
    }

    if (dataset === 'savings') {
      exportToCsv(
        `yuscoop-savings-portfolio-${dateStamp}.csv`,
        ['Account Number', 'Member Name', 'Savings Type', 'Balance (NGN)', 'Status'],
        savings.map((s) => [
          s.account_number,
          s.member_name,
          s.savings_type,
          Number(s.balance || 0),
          s.status || 'active',
        ])
      );
      toast.success('Savings portfolio CSV downloaded.');
      return;
    }

    if (dataset === 'loans') {
      exportToCsv(
        `yuscoop-loans-portfolio-${dateStamp}.csv`,
        [
          'Loan Number',
          'Member Name',
          'Principal (NGN)',
          'Interest Rate (%)',
          'Total Repayment (NGN)',
          'Amount Repaid (NGN)',
          'Outstanding Balance (NGN)',
          'Status',
        ],
        loans.map((l) => {
          const totalRepay = Number(l.total_repayment || l.amount || 0);
          const repaid = Number(l.amount_repaid || 0);
          return [
            l.loan_number || l.id.slice(0, 8),
            l.member_name,
            Number(l.amount || 0),
            Number(l.interest_rate || 0),
            totalRepay,
            repaid,
            Math.max(0, totalRepay - repaid),
            l.status,
          ];
        })
      );
      toast.success('Loans portfolio CSV downloaded.');
      return;
    }

    // Comprehensive financial report CSV
    const rows: (string | number)[][] = [
      ['FINANCIAL SUMMARY', 'Value', 'Notes'],
      ['Report Date', dateStamp, 'YUSCOOP Co-operative Financial Statement'],
      ['Total Circle Members', members.length, `${circles.length} total circles`],
      ['Total Completed Contributions (NGN)', financialTotals.totalContributions, ''],
      ['Total Completed Payouts (NGN)', financialTotals.totalPayouts, ''],
      ['Total Savings Balance (NGN)', financialTotals.totalSavings, `${savings.length} accounts`],
      ['Total Loans Disbursed (NGN)', financialTotals.totalLoanDisbursed, `${loans.length} loans`],
      ['Total Loan Repayments (NGN)', financialTotals.totalLoanRepaid, ''],
      ['Outstanding Loan Balance (NGN)', financialTotals.outstandingLoans, ''],
      ['Total Recorded Transactions', transactions.length, ''],
      ['', '', ''],
      ['CIRCLE PERFORMANCE', 'Status', 'Members | Contributions (NGN) | Payouts (NGN)'],
      ...circlePerformance.map((r) => [
        r.name,
        r.status,
        `${r.members} | ${r.contributions} | ${r.payouts}`,
      ]),
    ];

    exportToCsv(
      `yuscoop-full-financial-report-${dateStamp}.csv`,
      ['Section / Metric', 'Primary Value', 'Details'],
      rows
    );
    toast.success('Full financial report CSV downloaded.');
  };

  const handleExportPdf = (dataset: ExportDataset) => {
    const dateStamp = toISODate();
    setExportOpen(false);

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    const addHeader = (subtitle: string) => {
      doc.setFillColor(18, 25, 38);
      doc.rect(0, 0, pageWidth, 28, 'F');
      doc.setTextColor(218, 165, 62);
      doc.setFontSize(15);
      doc.setFont('helvetica', 'bold');
      doc.text('YUSFOOK CONSULTING & ASSOCIATES', 14, 12);
      doc.setTextColor(235, 240, 248);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`YUSCOOP Co-operative · ${subtitle}`, 14, 19);
      doc.setFontSize(8.5);
      doc.setTextColor(180, 190, 205);
      doc.text(`Generated: ${formatDate(new Date())}`, pageWidth - 14, 19, { align: 'right' });
      doc.setTextColor(20, 20, 20);
    };

    const getLastY = (fallback: number) => {
      const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
      return last?.finalY ? last.finalY + 8 : fallback;
    };

    const tableTheme = {
      headStyles: { fillColor: [30, 41, 59] as [number, number, number], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
      margin: { left: 14, right: 14 },
    };

    if (dataset === 'circles') {
      addHeader('Circle Performance Report');
      autoTable(doc, {
        startY: 36,
        head: [['Circle Name', 'Status', 'Members', 'Contributions', 'Payouts', 'Net Pool']],
        body:
          circlePerformance.length > 0
            ? circlePerformance.map((r) => [
                r.name,
                r.status.toUpperCase(),
                formatNumber(r.members),
                formatPdfNaira(r.contributions),
                formatPdfNaira(r.payouts),
                formatPdfNaira(r.netPool),
              ])
            : [['No circles available', '-', '-', '-', '-', '-']],
        ...tableTheme,
      });
      doc.save(`yuscoop-circle-performance-${dateStamp}.pdf`);
      toast.success('Circle performance PDF downloaded.');
      return;
    }

    if (dataset === 'savings') {
      addHeader('Savings Portfolio Statement');
      autoTable(doc, {
        startY: 36,
        head: [['Account No.', 'Member Name', 'Type', 'Balance', 'Status']],
        body:
          savings.length > 0
            ? savings.map((s) => [
                s.account_number,
                s.member_name,
                s.savings_type.toUpperCase(),
                formatPdfNaira(s.balance),
                (s.status || 'active').toUpperCase(),
              ])
            : [['No savings accounts available', '-', '-', '-', '-']],
        ...tableTheme,
      });
      doc.save(`yuscoop-savings-portfolio-${dateStamp}.pdf`);
      toast.success('Savings portfolio PDF downloaded.');
      return;
    }

    if (dataset === 'loans') {
      addHeader('Loan Portfolio & Repayment Report');
      autoTable(doc, {
        startY: 36,
        head: [['Loan No.', 'Member', 'Principal', 'Total Repayable', 'Repaid', 'Outstanding', 'Status']],
        body:
          loans.length > 0
            ? loans.map((l) => {
                const totalRepay = Number(l.total_repayment || l.amount || 0);
                const repaid = Number(l.amount_repaid || 0);
                return [
                  l.loan_number || l.id.slice(0, 8),
                  l.member_name,
                  formatPdfNaira(l.amount),
                  formatPdfNaira(totalRepay),
                  formatPdfNaira(repaid),
                  formatPdfNaira(Math.max(0, totalRepay - repaid)),
                  l.status.toUpperCase(),
                ];
              })
            : [['No loans recorded', '-', '-', '-', '-', '-', '-']],
        ...tableTheme,
      });
      doc.save(`yuscoop-loans-portfolio-${dateStamp}.pdf`);
      toast.success('Loans portfolio PDF downloaded.');
      return;
    }

    // Full Financial Report PDF
    addHeader('Comprehensive Financial Report');

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('1. Executive Financial Summary', 14, 37);

    autoTable(doc, {
      startY: 40,
      head: [['Financial Metric', 'Amount / Count']],
      body: [
        ['Total Circles & Enrolled Members', `${formatNumber(circles.length)} circles · ${formatNumber(members.length)} members`],
        ['Completed Circle Contributions', formatPdfNaira(financialTotals.totalContributions)],
        ['Completed Circle Payouts', formatPdfNaira(financialTotals.totalPayouts)],
        ['Total Member Savings Pool', `${formatPdfNaira(financialTotals.totalSavings)} (${formatNumber(savings.length)} accounts)`],
        ['Total Loans Disbursed (Principal)', formatPdfNaira(financialTotals.totalLoanDisbursed)],
        ['Total Loan Repayments Collected', formatPdfNaira(financialTotals.totalLoanRepaid)],
        ['Outstanding Loan Portfolio', formatPdfNaira(financialTotals.outstandingLoans)],
        ['Recorded Co-operative Transactions', formatNumber(transactions.length)],
      ],
      ...tableTheme,
    });

    let nextY = getLastY(105);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('2. Circle Performance Breakdown', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      head: [['Circle Name', 'Status', 'Members', 'Contributions', 'Payouts']],
      body:
        circlePerformance.length > 0
          ? circlePerformance.map((r) => [
              r.name,
              r.status.toUpperCase(),
              formatNumber(r.members),
              formatPdfNaira(r.contributions),
              formatPdfNaira(r.payouts),
            ])
          : [['No circles available', '-', '-', '-', '-']],
      ...tableTheme,
    });

    nextY = getLastY(170);
    if (nextY > 240) {
      doc.addPage();
      nextY = 20;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('3. Savings by Account Type', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      head: [['Savings Type', 'Total Balance']],
      body: savingsByType.map((s) => [s.name, formatPdfNaira(s.value)]),
      ...tableTheme,
    });

    nextY = getLastY(220);
    if (nextY > 240) {
      doc.addPage();
      nextY = 20;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('4. Loan Portfolio by Status', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      head: [['Loan Status', 'Count']],
      body: loansByStatus.map((l) => [l.status, formatNumber(l.count)]),
      ...tableTheme,
    });

    doc.save(`yuscoop-full-financial-report-${dateStamp}.pdf`);
    toast.success('Full financial report PDF downloaded.');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Analytics</h1>
        <SkeletonRows rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Circle contributions, savings distribution, and loan portfolio performance.
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <div className="relative" ref={exportMenuRef}>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setExportOpen((prev) => !prev)}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
            >
              <Download className="h-4 w-4" />
              Export Data
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </Button>

            {exportOpen && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--popover))] p-2 text-[hsl(var(--popover-foreground))] shadow-lg"
              >
                <div className="px-2.5 py-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                    PDF Reports
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportPdf('full')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[hsl(var(--destructive))]" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">Full Financial Report (PDF)</p>
                    <p className="truncate text-[11px] text-[hsl(var(--muted-foreground))]">
                      Summary, circles, savings &amp; loans
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportPdf('circles')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[hsl(var(--destructive))]" />
                  <span>Circle Performance (PDF)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportPdf('savings')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[hsl(var(--destructive))]" />
                  <span>Savings Portfolio (PDF)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportPdf('loans')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[hsl(var(--destructive))]" />
                  <span>Loans Portfolio (PDF)</span>
                </button>

                <div className="my-1.5 border-t border-[hsl(var(--border))]" />

                <div className="px-2.5 py-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                    CSV Spreadsheets
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportCsv('full')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[hsl(var(--success))]" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">Full Financial Report (CSV)</p>
                    <p className="truncate text-[11px] text-[hsl(var(--muted-foreground))]">
                      Executive summary + circle totals
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportCsv('circles')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[hsl(var(--success))]" />
                  <span>Circle Performance (CSV)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportCsv('savings')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[hsl(var(--success))]" />
                  <span>Savings Portfolio (CSV)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportCsv('loans')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[hsl(var(--success))]" />
                  <span>Loans Portfolio (CSV)</span>
                </button>
              </div>
            )}
          </div>

          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      {/* Financial Snapshot Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Completed Contributions</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {formatNaira(financialTotals.totalContributions)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Completed Payouts</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {formatNaira(financialTotals.totalPayouts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Savings Balance</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {formatNaira(financialTotals.totalSavings)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Outstanding Loans</p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {formatNaira(financialTotals.outstandingLoans)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Contributions by Circle</CardTitle>
            <CardDescription>Total contribution amounts per circle</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={circlePerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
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
                <Bar
                  dataKey="contributions"
                  name="Contributions"
                  fill="hsl(var(--chart-1))"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Savings by Type</CardTitle>
            <CardDescription>Distribution of savings across types</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={savingsByType}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={3}
                >
                  {savingsByType.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'hsl(var(--popover))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(v) => formatNaira(Number(v))}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Loans by Status</CardTitle>
          <CardDescription>Number of loans in each status</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={loansByStatus}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="status"
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="count" name="Loans" fill="hsl(var(--chart-2))" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Circle Performance</CardTitle>
          <CardDescription>Members, contributions and payouts per circle</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                  <th className="px-4 py-3 font-medium">Circle Name</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Members</th>
                  <th className="px-4 py-3 text-right font-medium">Contributions</th>
                  <th className="px-4 py-3 text-right font-medium">Payouts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[hsl(var(--border))]">
                {circlePerformance.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-xs text-[hsl(var(--muted-foreground))]"
                    >
                      No circles available.
                    </td>
                  </tr>
                ) : (
                  circlePerformance.map((row) => (
                    <tr key={row.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3 font-medium">{row.name}</td>
                      <td className="px-4 py-3">
                        <StatusText status={row.status} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(row.members)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(row.contributions)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(row.payouts)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
