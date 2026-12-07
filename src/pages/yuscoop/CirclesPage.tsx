import React, { useCallback, useEffect, useState } from 'react';
import { Coins, HandCoins, Pencil, Plus, Trash2, Users } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  SelectField,
  SkeletonRows,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';
import { formatNaira, formatNumber, toISODate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Circle, CircleMember } from '../../types/database';

export function CirclesPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Circle | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    contribution_amount: '',
    target_amount: '',
    cycle_frequency: 'monthly',
    max_members: '12',
    status: 'active',
  });

  const [payoutCircle, setPayoutCircle] = useState<Circle | null>(null);
  const [payoutForm, setPayoutForm] = useState({
    member_id: '',
    amount: '',
    payout_date: toISODate(),
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: cData }, { data: mData }, { data: contribData }] = await Promise.all([
      supabase.from('circles').select('*').order('created_at', { ascending: false }),
      supabase.from('circle_members').select('*'),
      supabase.from('contributions').select('circle_id, amount, status'),
    ]);

    const rawCircles = (cData as Circle[]) || [];
    const rawMembers = (mData as CircleMember[]) || [];
    const rawContribs = (contribData as { circle_id: string; amount: number; status: string }[]) || [];

    const enriched = rawCircles.map((c) => {
      const member_count = rawMembers.filter((m) => m.circle_id === c.id).length;
      const contributed = rawContribs
        .filter((ct) => ct.circle_id === c.id && ct.status === 'completed')
        .reduce((sum, ct) => sum + Number(ct.amount || 0), 0);
      return { ...c, member_count, contributed };
    });

    setCircles(enriched);
    setMembers(rawMembers);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      contribution_amount: '',
      target_amount: '',
      cycle_frequency: 'monthly',
      max_members: '12',
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Circle) => {
    setEditing(c);
    setForm({
      name: c.name,
      description: c.description || '',
      contribution_amount: String(c.contribution_amount || ''),
      target_amount: String(c.target_amount || ''),
      cycle_frequency: c.cycle_frequency || 'monthly',
      max_members: String(c.max_members || 12),
      status: c.status || 'active',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      contribution_amount: Number(form.contribution_amount) || 0,
      target_amount: Number(form.target_amount) || 0,
      cycle_frequency: form.cycle_frequency,
      max_members: Number(form.max_members) || 12,
      status: form.status,
    };

    const { error } = editing
      ? await supabase.from('circles').update(payload).eq('id', editing.id)
      : await supabase.from('circles').insert(payload);

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editing ? 'Circle updated.' : 'Circle created.');
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('circles').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Circle removed.');
    load();
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutCircle || !payoutForm.member_id) return;
    setSaving(true);
    const receipt_number = `RCP-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from('payouts').insert({
      circle_id: payoutCircle.id,
      member_id: payoutForm.member_id,
      amount: Number(payoutForm.amount) || 0,
      payout_date: payoutForm.payout_date,
      status: 'completed',
      confirmed: true,
      confirmed_at: new Date().toISOString(),
      receipt_number,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Payout recorded (${receipt_number}).`);
    setPayoutCircle(null);
    load();
  };

  const filtered = circles.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const circleMembers = payoutCircle
    ? members.filter((m) => m.circle_id === payoutCircle.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Circle Management</h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Create and oversee co-operative savings circles and scheduled payouts.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Circle
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search circles by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <SelectField
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="paused">Paused</option>
        </SelectField>
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Coins}
          title="No circles found"
          description="Create your first co-operative circle to start enrolling members and tracking contributions."
          action={<Button onClick={openCreate}>Create First Circle</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((circle) => {
            const pct =
              circle.target_amount > 0
                ? Math.min(100, Math.round(((circle.contributed || 0) / circle.target_amount) * 100))
                : 0;
            return (
              <Card key={circle.id}>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate">{circle.name}</CardTitle>
                    <CardDescription className="mt-0.5 capitalize">
                      {circle.cycle_frequency} cycle · Max {formatNumber(circle.max_members)} members
                    </CardDescription>
                  </div>
                  <StatusText status={circle.status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  {circle.description && (
                    <p className="line-clamp-2 text-xs text-[hsl(var(--muted-foreground))]">
                      {circle.description}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[hsl(var(--muted-foreground))]">Contribution</p>
                      <p className="mt-0.5 font-semibold tabular-nums">
                        {formatNaira(circle.contribution_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[hsl(var(--muted-foreground))]">Target Pool</p>
                      <p className="mt-0.5 font-semibold tabular-nums">
                        {formatNaira(circle.target_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[hsl(var(--muted-foreground))]">Contributed</p>
                      <p className="mt-0.5 font-semibold tabular-nums">
                        {formatNaira(circle.contributed || 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[hsl(var(--muted-foreground))]">Members</p>
                      <p className="mt-0.5 flex items-center gap-1 font-semibold tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[hsl(var(--muted-foreground))]" />
                        {circle.member_count || 0} / {circle.max_members}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-[hsl(var(--muted-foreground))]">
                      <span>Pool Progress</span>
                      <span className="tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                      <div
                        className="h-full bg-[hsl(var(--primary))] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[hsl(var(--border))] pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPayoutCircle(circle);
                        setPayoutForm({
                          member_id: '',
                          amount: String(circle.target_amount || circle.contribution_amount || ''),
                          payout_date: toISODate(),
                        });
                      }}
                    >
                      <HandCoins className="h-3.5 w-3.5" />
                      Payout
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(circle)}
                        aria-label={`Edit ${circle.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(circle.id)}
                        aria-label={`Delete ${circle.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[hsl(var(--destructive))]" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Circle Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Circle' : 'Create New Circle'}
        description="Configure contribution schedule, member cap, and target pool."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Circle Name</FieldLabel>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Yuscoop Emerald Cycle A"
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Description</FieldLabel>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional notes on cycle rules or eligibility"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Contribution Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={0}
                value={form.contribution_amount}
                onChange={(e) => setForm({ ...form, contribution_amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Target Pool Amount (NGN)</FieldLabel>
              <Input
                type="number"
                required
                min={0}
                value={form.target_amount}
                onChange={(e) => setForm({ ...form, target_amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Cycle Frequency</FieldLabel>
              <SelectField
                value={form.cycle_frequency}
                onChange={(e) => setForm({ ...form, cycle_frequency: e.target.value })}
              >
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Max Members</FieldLabel>
              <Input
                type="number"
                min={2}
                required
                value={form.max_members}
                onChange={(e) => setForm({ ...form, max_members: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Status</FieldLabel>
            <SelectField
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
            </SelectField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Circle'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Instant Circle Payout Modal */}
      <Modal
        open={Boolean(payoutCircle)}
        onClose={() => setPayoutCircle(null)}
        title={`Record Payout · ${payoutCircle?.name || ''}`}
        description="Disburse and confirm a circle payout to an enrolled member."
      >
        <form onSubmit={handlePayout} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel>Member</FieldLabel>
            <SelectField
              required
              value={payoutForm.member_id}
              onChange={(e) => setPayoutForm({ ...payoutForm, member_id: e.target.value })}
            >
              <option value="">
                {circleMembers.length === 0 ? 'No members in this circle' : 'Select member'}
              </option>
              {circleMembers.map((m) => (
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
                value={payoutForm.amount}
                onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Payout Date</FieldLabel>
              <Input
                type="date"
                required
                value={payoutForm.payout_date}
                onChange={(e) => setPayoutForm({ ...payoutForm, payout_date: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayoutCircle(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || circleMembers.length === 0}>
              {saving ? 'Recording...' : 'Confirm Payout'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
