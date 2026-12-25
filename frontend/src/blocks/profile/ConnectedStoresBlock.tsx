'use client';

import { retailersConfig } from '@/lib/api';
import { useDaam } from '@/context/DaamContext';
import { PillSwitch } from '@/components/PillSwitch';

/**
 * Connected retailers toggle card allowing users to enable/disable stores for comparisons.
 */
export function ConnectedStoresBlock() {
  const { connectedSources, toggleShoppingSource } = useDaam();

  return (
    <div className="liquid-glass rounded-[28px] p-6">
      <div className="flex items-center justify-between pb-4 mb-4 border-b hairline-border">
        <div>
          <h3 className="text-[16px] font-semibold ink-primary">Connected Stores</h3>
          <p className="text-[12.5px] ink-secondary font-normal mt-0.5">
            Toggle retailers included in comparisons.
          </p>
        </div>
      </div>
      <div id="profile-sources-list" className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
        {retailersConfig.map((store) => {
          const isOn = Boolean(connectedSources[store.key]);
          return (
            <div
              key={store.key}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-full subtle-glass"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOn ? 'bg-[#16a34a]' : 'bg-[#868a96]'
                  } shrink-0`}
                />
                <span className="text-[13px] font-medium ink-primary truncate">{store.key}</span>
                <span className="text-[11px] ink-muted hidden sm:inline">{store.group}</span>
              </div>
              <PillSwitch
                checked={isOn}
                onToggle={() => toggleShoppingSource(store.key)}
                ariaLabel={`Toggle ${store.key}`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
