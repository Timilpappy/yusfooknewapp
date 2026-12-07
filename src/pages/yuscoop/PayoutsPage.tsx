import React, { useCallback, useEffect, useState } from 'react';
import { Check, HandCoins, Plus } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  StatusText,
  useToast,
} from '../../components/ui/Primitives';
import { formatDate, formatNaira, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Circle, CircleMember, Payout } from '../../types/database';

export function PayoutsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    circle_id: '',
    member_id: '',
    amount: '',
    payout_date: toISODate(),
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: pData }, { data: cData }, { data: mData }] = await Promise.all([
      supabase
        .from('payouts')
        .select('*, member:circle_members(*), circle:circles(*)')
        .order('payout_date', { ascending: false }),
      supabase.from('circles').select('*').order('name'),
      supabase.from('circle_members').select('*').order('full_name'),
    ]);
    setPayouts((pData as Payout[]) || []);
    setCircles((cData as Circle[]) || []);
    setMembers((mData as CircleMember[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('payouts').insert({
      circle_id: form.circle_id,
      member_id: form.member_id,
      amount: Number(form.amount) || 0,
      payout_date: form.payout_date,
      status: 'pending',
      confirmed: false,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Payout scheduled.');
    setModalOpen(false);
    load();
  };

  const confirmPayout = async (p: Payout) => {
    const receipt_number = p.receipt_number || `RCP-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase
      .from('payouts')
      .update({
        status: 'completed',
        confirmed: true,
        confirmed_at: new Date().toISOString(),
        receipt_number,
      })
      .eq('id', p.id);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Payout confirmed (${receipt_number}).`);
    load();
  };

  const totalPayouts = payouts
    .filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingCount = payouts.filter((p) => p.status === 'pending').length;
  const completedCount = payouts.filter((p) => p.status === 'completed').length;

  const availableMembers = members.filter((m) => m.circle_id === form.circle_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Payouts</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Schedule, disburse, and confirm circle payouts with receipt tracking.
          </p>
        </div>
        <Button
          onClick={() => {
            const first = circles[0];
            setForm({
              circle_id: first?.id || '',
              member_id: '',
              amount: first ? String(first.target_amount) : '',
              payout_date: toISODate(),
            });
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Record New Payout
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Total Payouts</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatNaira(totalPayouts)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Pending Confirmation</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{pendingCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Completed</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{completedCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={5} />
            </div>
          ) : payouts.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={HandCoins}
                title="No payouts recorded"
                description="Schedule circle payouts to members when cycle pools mature."
                action={<Button onClick={() => setModalOpen(true)}>Record First Payout</Button>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border))] text-left text-xs text-[hsl(var(--muted-foreground))]">
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Circle</th>
                    <th className="px-4 py-3 font-medium">Payout Date</th>
                    <th className="px-4 py-3 font-medium">Receipt</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[hsl(var(--border))]">
                  {payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-[hsl(var(--muted)/0.45)]">
                      <td className="px-4 py-3 font-medium">{p.member?.full_name || '—'}</td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))]">
                        {p.circle?.name || '—'}
                      </td>
                      <td className="px-4 py-3 text-[hsl(var(--muted-foreground))] tabular-nums">
                        {formatDate(p.payout_date)}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-[hsl(var(--muted-foreground))]">
                        {p.receipt_number || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNaira(p.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === 'pending' && (
                          <Button variant="outline" size="sm" onClick={() => confirmPayout(p)}>
                            <Check className="h-3.5 w-3.5" />
                            Confirm
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record New Payout"
        description="Assign a circle payout to an enrolled member."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Circle</FieldLabel>
            <SelectField
              required
              value={form.circle_id}
              onChange={(e) => {
                const c = circles.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  circle_id: e.target.value,
                  member_id: '',
                  amount: c ? String(c.target_amount) : form.amount,
                });
              }}
            >
              <option value="">Select circle</option>
              {circles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Member</FieldLabel>
            <SelectField
              required
              value={form.member_id}
              onChange={(e) => setForm({ ...form, member_id: e.target.value })}
            >
              <option value="">
                {availableMembers.length === 0 ? 'No members in this circle' : 'Select member'}
              </option>
              {availableMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Payout Date</FieldLabel>
              <Input
                type="date"
                required
                value={form.payout_date}
                onChange={(e) => setForm({ ...form, payout_date: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || availableMembers.length === 0}>
              {saving ? 'Saving...' : 'Schedule Payout'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
