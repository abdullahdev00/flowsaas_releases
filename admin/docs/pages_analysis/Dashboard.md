# Dashboard Page Analysis

## Purpose
The Dashboard serves as the central command center for the restaurant administrator. It provides a real-time, comprehensive overview of the business's operational health and financial performance over the last 24 hours.

## Key Features
- **Real-time Performance Metrics**: 
    - **24h Revenue**: Total sales in the last 24 hours.
    - **Unprocessed Orders**: Count of orders currently in 'pending' or 'verifying' status.
    - **24h Volume**: Total number of orders placed in the last 24 hours.
    - **Active Now**: Live count of orders being cooked, prepared, or delivered.
- **Trend Analysis**: Automatically compares rolling 24-hour revenue against yesterday's total (from `analytics_vault`) to show growth/decline percentages.
- **Live Sales Velocity**: An interactive bar chart visualizing order frequency throughout the day (segmented into hourly blocks).
- **Recent Orders Table**: A summary list of the 5 most recent orders with quick-glance status and delivery method icons.
- **Trending Products**: Highlights the top 3 best-selling items (products or deals) in the current 24-hour window.
- **Quick Shortcuts**: One-click access to core management areas (Menu, Orders, Customers, Reports).

## Functional Capabilities
- **Operational Monitoring**: Real-time tracking of kitchen and delivery workloads.
- **Financial Tracking**: Instant visibility into daily revenue and trends.
- **Inventory Insights**: Identification of high-demand items for better stock planning.
- **Navigation Hub**: Acts as a jumping-off point for all administrative tasks.

## Code Details (Admin Context)
- **Data Source**: Firebase Firestore (`orders`, `products`, `deals`, `analytics_vault`).
- **Real-time**: Uses `onSnapshot` for immediate UI updates without page refreshes.
- **White-Labeling**: Respects client-specific branding (via `ConfigContext`).
