import ProfileHeader from '../components/modules/profile/ProfileHeader';
import PersonalInfo from '../components/modules/profile/PersonalInfo';
import FavoriteProducts from '../components/modules/profile/FavoriteProducts';
import SavedAddresses from '../components/modules/profile/SavedAddresses';
import ActiveOrders from '../components/modules/profile/ActiveOrders';

export default function Profile() {
    return (
        <div className="flex flex-1 relative w-full">
            <main className="flex-1 flex flex-col p-4 md:p-8 lg:p-12 w-full max-w-5xl mx-auto">
                <div className="flex flex-col gap-2 mb-10 items-center md:items-start text-center md:text-left">
                    <h1 className="text-main text-4xl md:text-5xl font-black leading-tight tracking-[-0.033em]">My Profile</h1>
                    <p className="text-muted text-base md:text-lg font-normal max-w-md">Manage your account details and delivery addresses.</p>
                </div>

                <ProfileHeader />

                <PersonalInfo />
                <ActiveOrders />
                <FavoriteProducts />

                <SavedAddresses />
            </main>
        </div>
    );
}
