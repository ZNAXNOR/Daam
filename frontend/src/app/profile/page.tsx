'use client';

import { useDaam } from '@/context/DaamContext';
import { BackButton } from '@/components/BackButton';
import { ProfilePassBlock } from '@/blocks/profile/ProfilePassBlock';
import { ConnectedStoresBlock } from '@/blocks/profile/ConnectedStoresBlock';
import { DeliveryAddressesBlock } from '@/blocks/profile/DeliveryAddressesBlock';
import { WishlistBlock } from '@/blocks/profile/WishlistBlock';

export default function ProfilePage() {
  const { previousRoute } = useDaam();
  const backLabel = previousRoute === '/results' ? 'Back to Search Results' : 'Back to Home';

  return (
    <main
      id="view-profile"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 sm:pt-3 pb-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <BackButton
          href={previousRoute}
          label={backLabel}
          labelClassName="back-btn-label"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-6">
          <ProfilePassBlock />
          <ConnectedStoresBlock />
        </div>

        <div className="lg:col-span-8 space-y-6">
          <DeliveryAddressesBlock />
          <WishlistBlock />
        </div>
      </div>
    </main>
  );
}
