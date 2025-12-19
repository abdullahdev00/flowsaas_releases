export interface Category {
    id: string; // "starters", "mains"
    label: string; // "Starters", "Main Courses"
    order: number; // For sorting
}

export interface MenuItem {
    id: string;
    title: string;
    description: string;
    price: number;
    imageUrl: string;
    category: string; // Foreign key to Category.id
    tags?: string[];
    isAvailable: boolean;
    createdAt?: any;
}
