import type { MenuItem, Category } from '../types/menu';

export const INITIAL_CATEGORIES: Category[] = [
    { id: "signature", label: "Chef's Signatures", order: 1 },
    { id: "starters", label: "Starters", order: 2 },
    { id: "mains", label: "Main Courses", order: 3 },
    { id: "desserts", label: "Desserts", order: 4 },
];

export const INITIAL_PRODUCTS: Omit<MenuItem, 'id'>[] = [
    // Signatures
    {
        title: "Truffle Smash",
        price: 18,
        description: "Aged cheddar, caramelized onions, truffle aioli on brioche.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuCe38d8vCZrLgF_yNhI6f0n_P6Yc1MH1842xhGDe87a35F64JkY6xll42tixB8Qy-I3XIS4905blwS1L28isSCu-mI_vKArdYFcpBfEQgeu8tScsC_wTXMwqlIE1ClCE2WBo6vsPyzI_61c38J5Y_dQgzLwGA2vYc-O18ZB_SuoiT_f9UXFQRw9E8HMujd1Fd1V31AVqshes4FnOJek2xwNS74Cxcx6HfD6tSgMnLRocqUXs2gxuBeXsPS0rh3yKj7Wx2XJplBa8rE",
        category: "signature",
        tags: ["Bestseller"],
        isAvailable: true
    },
    {
        title: "Summer Harvest",
        price: 15,
        description: "Mixed greens, strawberries, pecans, goat cheese, balsamic glaze.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuB2NkK4SybSlc8zBcGYFhlLNSPLsdV-l_B3Dcy_xd55u3_sOVpnJPXCSpcp8LQsA7X4rHOXdc995KIOnIO-jJEPRYWmKmyoNMLerMbg84kRFL3sY4bHGGmLiUvrKjTxMV5xYzxzffyjHyyFttEAZK7ppfWF0-L4mlkBBiD9Zr9hAYVJSyJIFcNlgdDFSryCvkW15i4NphRYc5gyD9jcj2y49yUFq-qsaj0zlsEmnCjQ5mANJQq-5RgQ47iX1F73Vti3QH8JQE0BSEY",
        category: "signature",
        tags: ["Vegetarian"],
        isAvailable: true
    },
    {
        title: "Artisan Fire",
        price: 22,
        description: "San Marzano tomato sauce, buffalo mozzarella, fresh basil.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuBZSY0QeQD5_wz8T2fg1WYB2RlkygDMopB0y_VasWhXtpJqTc_UivtXTduQYQJhgfwxhcNfWI0IrzmaTTV8QARdHfyMUjd2qVWC6jRNzVyzWsVbmheheUc-iXV3R5FYJtr-4uvJ5OUVwuH86cq8yh0LoHyM-5bbFnNDazQIGiFy2z_jDawncj3dPQghxfgZ9LPumSGE9gdPQDV5_YpaTq1TPVoAKth8EecI6BXi2YhvsjqkM5kNWIvp6VVvQbaUiXwNaXS8ml8eDss",
        category: "signature",
        isAvailable: true
    },
    // Starters
    {
        title: "Wagyu Beef Carpaccio",
        price: 24,
        description: "Thinly sliced A5 Wagyu, truffle oil, parmesan shavings, capers.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuDJLIYax5EpiA-unJ6HSMY4lJIM0b12s8rIPzwoOFNyDcq0YrQwWEBZXJSR_BRKpUn7rXfL1AbsD-URq9GsbvOmG5RA7UQEyR6xk4nQO86s5cfrYmscp2gQsnETvwNmIfNpaKQqanPIqpMttxrxWVC4c6NeqzU-6brYu6KNhAUcuZo8xH2sdG-Hwi_DA9tiWPdnjsz3Pwoz5IbG7-wnnUTPbc16gFClOP9QWe_KrmullQF6P334c_7Ci6ZEbWlz840YcMRLdHBMz60",
        category: "starters",
        isAvailable: true
    },
    {
        title: "Pan-Seared Scallops",
        price: 21,
        description: "Cauliflower purée, crispy pancetta, lemon butter emulsion.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuCmv-M4dTwkwcopPAVqHVWNQJgDOSMCA2Dvhv4dAv47aDLcmu-fHMSXPCVtegpvuC78rPWoWFh0bitakwHr97zSBbEM5BiMszn5H95DgcLSF40_V239A643oTTu-ELiIX49c53pIZ5BF-Pr7LCnynHg452rt6k_zTs-DBTRU4FwFvPmIE69-dhfwS_Xl0moyXVWwcjhlIWSmRmv4OET9XaLNIUv42Sr8eRCp7pGYXlT9avsCD6FlAAZ4wnwLlKK1oMg2auxx6WzNyU",
        category: "starters",
        isAvailable: true
    },
    {
        title: "Burrata & Heirloom",
        price: 19,
        description: "Fresh burrata, heirloom tomatoes, basil pesto, balsamic reduction.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuADKnSp4jFhARDCpvvJhlEPxvm08H7Hg9ltUhWABfu-ly4V5qTLHvZuybAVaqXVy-5B3Wji6woxMJ9o2HUBg3xDLv911yWcvn_pEv39ecL2LaCrjNvqioA-6EpOCQ-OJrkeB0zVvLV7eNYiNMDO1Bb9B2H-2Of2NuyK2VlWxMd2vqnoBUsl8yaoT26y7n3w0l3Vps4sEwy1DGiMjCKDVrqEeLs-skm-uK6SMC5TjgLS0kKwcf3G80pD2qvMxh4g5o_sT1Drd3sgROs",
        category: "starters",
        isAvailable: true
    },
    {
        title: "Lobster Bisque",
        price: 16,
        description: "Creamy lobster soup, cognac, crème fraîche, chives.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuA0YrRkGU21lWMfnGpBNiYZOGPXDDX-n7VbO5fmtRd_o5CLjH7-9flKtTMCsFPQuQJwNXj41SactyC6NvNRXOOcty1kX8RWZGVI0qmK1FeNQ8GrLA8fxYFBjUV6WO7PtbyAgjLdliUmJK2RHD1i2yUDv-0ev5MlA29QqIdqY5NiUF0oOsi0HkY_GIDzdXQ5Wgp41Qz-RwcChCE1-ZzyhwJdq9mgDj35QudHsyz3-_TNtsSLru1sa98H86_WPxBbvnG5h2jCmmALDb4",
        category: "starters",
        isAvailable: true
    },
    // Mains
    {
        title: "Signature Ribeye",
        price: 45,
        description: "12oz Prime Ribeye, rosemary garlic butter, served with truffle mashed potatoes and grilled asparagus.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuAtcQhPNwCDIw0LTrgmWiIOtCgC6PUg_CvSycF1b9fHRaCpydKAftKcIEjwBzUi1pd2ZXqzrpIXcqEGkopmlNwr3O6Iqo-qsJrwtx5EB5_cwwGJrH6qJNlKAIERDq15vvOUFegmb0BCviVt8_LJCWT86d7iaadSMwUArqB6V8L3MPrm8AQkPqyN9t52nlNjVaqFni51ozo1QQYbhOQgtsK7K9meddBTUqL2WAx-ub_ESHizMrh9_C3dlW0c0ZGANjmC_nX9IbRYK88",
        category: "mains",
        isAvailable: true
    },
    {
        title: "Miso Glazed Black Cod",
        price: 38,
        description: "Sustainably sourced cod, sweet miso glaze, bok choy, ginger dashi.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuCH9TEi6KCsZscA4obh0I3AMzbZVpqy_Iac3jmOHcYTeqU-YugpICLy3UjlxoiVv6Qln8dFZXltPAWCHQDzv8lg2iMX_ysyL7Hn-KtdJgTUN1nb8-59STnznQEnrdPfGnt8zLN8czF1KBSIx-txuQW0soKNuqMuF7a_lTN1TRHUohOXDjSFcKczZyQmx7MhOTMUtqE4H5LU4PR2AzhWCm1XhMUyKl35XU0Nac55OatflpIepagnsbgZbEqDgDqQFux7a2YGuPi22yA",
        category: "mains",
        isAvailable: true
    },
    {
        title: "Herb-Crusted Lamb Rack",
        price: 42,
        description: "New Zealand lamb, dijon herb crust, red wine reduction, ratatouille.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuC33iuhVvFZxU9aGVkPpf0jAShaFWUYnBn0wuXZMoIbeiWZUBTiDXUqO0VP9Hd6MK5KaOCdmfSm9Yai25Hx0oeARmvaMlVBavxb-UOzUc0MdMrrXtwNOU1_XLcL6p5_EkW_nhaHUIM6CqPaxLNBXSvc746ZX7rNtiKS0NJkOHNzWsNZ6ZiV-1fHoyN1QVf2Ow_X8VLDPPtzfNoEvFuCYkLJZm2fD_oLLARpf9i9oZuhFip3za1h5-vb_LZEz0Zb9pnSpcAGTk0v2Rs",
        category: "mains",
        isAvailable: true
    },
    // Desserts
    {
        title: "Gold Leaf Chocolate Cake",
        price: 14,
        description: "Dark chocolate ganache, 24k edible gold, raspberry coulis.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuCy8SjzVhx-tNW7_agrVvQSkn0wssDJZFdHDqENbkN_IcjBBPztaC--D3_mTTn-WoRzLCkLm37z6LBWG3z8BZSizt21-iQuvwcVwLUoADHJrbrI9PjsDxLDi5_m_wwEkhBx8QEoViMglhP_QykuXXP7poZWjOjiXuXQDXU3aBnMXPbh-kDgJCdlH1itk4lHFQcSWJaUnMx9MMwWp1jn48tGdXFtgxKqf-FjJI3jaUeQZ0zjY0CC8Q5qfZOic_LOcwyPFh7jt1PgtIk",
        category: "desserts",
        isAvailable: true
    },
    {
        title: "Vanilla Bean Panna Cotta",
        price: 12,
        description: "Berry compote, almond crumble, fresh mint.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuAOXf1HXr-hCvuxOTvwXceax8LP5uruUHZGuOmBNg9JPhocfWgWYQz-WWi1jdmuPKBTjqNhmQ6mTJ0RjA2hDm957naJ6b51_agiPBVMXnVYC_O2E5rt9BPfTnVdbBpszNQOEH4hZ2oGW0GPOTp5fpMM_lpCaGh4GmRfczXZ8bT1vLDI9tIEQRdmEow36Vj0G8PhizUIH5CmhReOwSTiDFaxKjre2mniO5-OvggMB0ol95SUcv23mrxC9If_v7DWrPWle6cZs22qKj0",
        category: "desserts",
        isAvailable: true
    },
    {
        title: "Artisan Cheese Board",
        price: 18,
        description: "Selection of 3 cheeses, honeycomb, crackers.",
        imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuAlMr9JF6v9xovEo22PqVwq0F5IBeH0h_3qpV_8G4z0ZryLAi7XqyoU23DU-NYS95nu4O9lHPv9wlWO1WgbbhYveExlZTMhu8tGdzWAImQH0c04g4ufyAupwhpu8-AKMvPNpya4CVyD8I1cPVs-xKrwJb0PfAPbRSXoRhm9H5fJC9gTey5nKvE7Pyt0iUKYSFkXdOOGQxALKutdsvAtLgMqXbEFWJw5PNpEWk3wSgnXZeuDJU3EjjByUPXB0VIbRXzG1Dq_6tPOywg",
        category: "desserts",
        isAvailable: true
    }
];
