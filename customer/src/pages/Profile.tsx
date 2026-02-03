import ProfileHeader from '../components/modules/profile/ProfileHeader';
import PersonalInfo from '../components/modules/profile/PersonalInfo';
import FavoriteProducts from '../components/modules/profile/FavoriteProducts';
import SavedAddresses from '../components/modules/profile/SavedAddresses';
import ActiveOrders from '../components/modules/profile/ActiveOrders';
import LedgerInfo from '../components/modules/profile/LedgerInfo';
import ProfileSection from '../components/modules/profile/ProfileSection';
import { User, BookOpen, ShoppingBag, Heart, MapPin } from 'lucide-react';
import { useUserProfileStore } from '../store/useUserProfileStore';

export default function Profile() {
    const { profile } = useUserProfileStore();

    return (
        <div className="flex flex-1 relative w-full">
            <main className="flex-1 flex flex-col p-4 md:p-8 lg:p-12 w-full max-w-5xl mx-auto">
                <div className="flex flex-col gap-1 mb-8 items-center md:items-start text-center md:text-left">
                    <h1 className="text-main text-3xl md:text-4xl font-black leading-tight tracking-[-0.033em]">My Profile</h1>
                    <p className="text-muted text-sm md:text-base font-normal max-w-md opacity-70">Manage your account details and delivery addresses.</p>
                </div>

                <ProfileHeader />

                <ProfileSection
                    id="personal"
                    title="Personal Information"
                    icon={<User size={24} />}
                    subtitle="Contact details and account security"
                >
                    <PersonalInfo />
                </ProfileSection>

                {profile?.isLedgerEnabled && (
                    <ProfileSection
                        id="khata"
                        title="Khata / Ledger"
                        icon={<BookOpen size={24} />}
                        subtitle="Detailed credit balance & transaction history"
                    >
                        {(isOpen: boolean) => <LedgerInfo isVisible={isOpen} />}
                    </ProfileSection>
                )}

                <ProfileSection
                    id="orders"
                    title="Active Orders"
                    icon={<ShoppingBag size={24} />}
                    subtitle="Live tracking of your current orders"
                >
                    {(isOpen: boolean) => <ActiveOrders isVisible={isOpen} />}
                </ProfileSection>

                <ProfileSection
                    id="favorites"
                    title="Favorite Flavors"
                    icon={<Heart size={24} />}
                    subtitle="Items you love the most"
                >
                    <FavoriteProducts />
                </ProfileSection>

                <ProfileSection
                    id="addresses"
                    title="Saved Addresses"
                    icon={<MapPin size={24} />}
                    subtitle="Your delivery destinations"
                >
                    <SavedAddresses />
                </ProfileSection>
            </main>
        </div>
    );
}

