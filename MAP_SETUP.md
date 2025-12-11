# 🗺️ Map Integration Setup

## Installation

The app now includes an interactive map for location selection. You need to install the map library:

### For Expo (Recommended)

Run this command in your project directory:

```bash
npx expo install react-native-maps
```

### Manual Installation

If the above doesn't work, install directly:

```bash
npm install react-native-maps
```

### For iOS (if building native app)

If you're building a native iOS app, you may need to add this to your `app.json`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-location",
        {
          "locationAlwaysAndWhenInUsePermission": "Allow $(PRODUCT_NAME) to use your location."
        }
      ]
    ]
  }
}
```

## Features Added

✅ **Interactive Map**: Tap on the map to select a location
✅ **GPS Integration**: Get current location with one tap
✅ **Visual Marker**: See selected location on the map
✅ **Problem Topic Field**: Add a topic/category for each problem
✅ **Reorganized Form**: 
   - Topic at top
   - Map in middle
   - Description at bottom

## How to Use

1. **Enter Problem Topic**: e.g., "Pothole", "Broken Streetlight", "Garbage Issue"
2. **Add Image** (optional): Tap "Add Image" button
3. **Select Location**: 
   - Tap anywhere on the map to set location
   - OR tap "📍 Get Current Location" for GPS
   - OR enter latitude/longitude manually
4. **Enter Description**: Detailed description at the bottom
5. **Post Problem**: Tap "Post Problem" button

## Troubleshooting

### Map not showing?
- Make sure you've installed `react-native-maps`
- Restart your Expo development server
- Check that location permissions are granted

### Location not working?
- Grant location permissions when prompted
- Make sure GPS is enabled on your device
- Check internet connection for map tiles

### Build errors?
- Run `npx expo install react-native-maps` to ensure compatibility
- Clear cache: `npx expo start -c`
- Rebuild: `npx expo prebuild --clean`

