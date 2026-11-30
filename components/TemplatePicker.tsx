"use client";

import { useState } from "react";
import type { TemplateRef } from "@/lib/launch";
import type { Campaign } from "@/lib/mock";
import { Check } from "./ui";

function Column<T extends { id: string; name: string; status: string }>({
  title,
  items,
  selected,
  onSelect,
  empty,
  activeOnly,
}: {
  title: string;
  items: T[] | null;
  selected?: string;
  onSelect: (id: string) => void;
  empty: string;
  activeOnly: boolean;
}) {
  const [q, setQ] = useState("");
  const shown = (items ?? []).filter(
    (i) =>
      i.name.toLowerCase().includes(q.toLowerCase()) &&
      (!activeOnly || i.status === "ACTIVE" || i.id === selected),
  );
  return (
    <div className="flex min-w-0 flex-col">
      <div className="border-b border-line px-3 py-2">
        <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted">{title}</div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${title.toLowerCase()}`}
          className="h-7 w-full rounded border border-line bg-surface px-2 text-xs outline-none focus:border-accent"
        />
      </div>
      <div className="h-52 overflow-y-auto p-1">
        {items === null ? (
          <p className="grid h-full place-items-center px-3 text-center text-xs text-muted">{empty}</p>
        ) : shown.length === 0 ? (
          <p className="grid h-full place-items-center px-3 text-center text-xs text-muted">Nothing matches.</p>
        ) : (
          shown.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => onSelect(i.id)}
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors ${
                i.id === selected ? "bg-accent-soft font-medium text-accent" : "hover:bg-sunken"
              }`}
            >
              <span
                title={i.status === "ACTIVE" ? "Active" : "Paused"}
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  i.status === "ACTIVE" ? "bg-accent" : "bg-line"
                }`}
              />
              <span className="truncate">{i.name}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export default function TemplatePicker({
  tree,
  value,
  onChange,
}: {
  tree: Campaign[];
  value: TemplateRef;
  onChange: (v: TemplateRef) => void;
}) {
  const [activeOnly, setActiveOnly] = useState(false);
  const campaign = tree.find((c) => c.id === value.campaignId);
  const adSet = campaign?.adSets.find((s) => s.id === value.adSetId);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <Check checked={activeOnly} onChange={setActiveOnly} label="Only active" />
      </div>
      <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-lg border border-line md:grid-cols-3 md:divide-x md:divide-y-0">
        <Column
          title="Campaigns"
          items={tree}
          selected={value.campaignId}
          onSelect={(id) => onChange({ campaignId: id })}
          empty=""
          activeOnly={activeOnly}
        />
        <Column
          title="Ad sets"
          items={campaign ? campaign.adSets : null}
          selected={value.adSetId}
          onSelect={(id) => onChange({ campaignId: value.campaignId, adSetId: id })}
          empty="Select a campaign first"
          activeOnly={activeOnly}
        />
        <Column
          title="Ads"
          items={adSet ? adSet.ads : null}
          selected={value.adId}
          onSelect={(id) => onChange({ ...value, adId: id })}
          empty="Select an ad set first"
          activeOnly={activeOnly}
        />
      </div>
    </div>
  );
}
