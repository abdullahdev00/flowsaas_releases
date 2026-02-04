import Hero from '../components/sections/Hero';
import PromotionalDeals from '../components/sections/PromotionalDeals';
import MenuPreview from '../components/sections/MenuPreview';
import Features from '../components/sections/Features';
import Heritage from '../components/sections/Heritage';
import Testimonials from '../components/sections/Testimonials';
import DownloadApp from '../components/sections/DownloadApp';
import { useCategories } from '../hooks/useCategories';
import { useMenu } from '../hooks/useMenu';

export default function Home() {
    // Prefetching logic: Trigger hooks at the top level of Home
    // This fills the cache before the user even clicks 'Menu'
    useCategories();
    useMenu();

    return (
        <>
            <Hero />
            <PromotionalDeals />
            <MenuPreview />
            <Features />
            <DownloadApp />
            <Heritage />
            <Testimonials />
        </>
    );
}
