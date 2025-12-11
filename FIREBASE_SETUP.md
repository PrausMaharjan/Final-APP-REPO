# Firebase Realtime Database Setup Guide

## Current Configuration
- **Database URL**: `https://mobileprogrammming-3bf16-default-rtdb.firebaseio.com/`
- **Database Path**: `problems/`

## Important: Database Security Rules

For the app to save data, you need to configure Firebase Realtime Database rules. 

### Option 1: Allow All Reads/Writes (Development Only - NOT for Production)

Go to Firebase Console → Realtime Database → Rules tab and set:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

⚠️ **WARNING**: This allows anyone to read/write. Only use for testing!

### Option 2: Authenticated Users Only (Recommended)

```json
{
  "rules": {
    "problems": {
      ".read": "auth != null",
      ".write": "auth != null",
      "$problemId": {
        ".validate": "newData.hasChildren(['description', 'location', 'status', 'userId', 'userName', 'createdAt'])",
        "description": {
          ".validate": "newData.isString() && newData.val().length > 0"
        },
        "location": {
          ".validate": "newData.hasChildren(['latitude', 'longitude'])",
          "latitude": {
            ".validate": "newData.isNumber()"
          },
          "longitude": {
            ".validate": "newData.isNumber()"
          }
        },
        "status": {
          ".validate": "newData.isString()"
        },
        "userId": {
          ".validate": "newData.isString() && newData.val() === auth.uid"
        },
        "userName": {
          ".validate": "newData.isString()"
        },
        "createdAt": {
          ".validate": "newData.isNumber()"
        }
      }
    },
    "test": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}
```

## How to Update Rules

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `mobileprogrammming-3bf16`
3. Click on **Realtime Database** in the left menu
4. Click on the **Rules** tab
5. Paste one of the rule sets above
6. Click **Publish**

## Testing the Connection

1. Run the app
2. Login with your account
3. Click the **🧪 Test Database Connection** button
4. If successful, you'll see a success message
5. Check Firebase Console → Realtime Database → Data tab to see the test entry

## Data Structure

The app saves data in this format:

```
problems/
  └── {auto-generated-key}/
      ├── description: "Problem description text"
      ├── image: "https://firebasestorage.googleapis.com/..."
      ├── location:
      │   ├── latitude: 40.7128
      │   └── longitude: -74.0060
      ├── status: "Submitted"
      ├── userId: "user-uid-here"
      ├── userName: "User Name"
      ├── createdAt: 1234567890
      └── updatedAt: 1234567890
```

## Troubleshooting

### Data shows as `null` in Firebase Console
- Check Database Rules (see above)
- Make sure you're logged in the app
- Check browser console for error messages
- Verify Firebase configuration in `firebaseConfig.js`

### Permission Denied Error
- Update Database Rules to allow authenticated users (Option 2 above)
- Make sure user is logged in before posting

### Connection Issues
- Check internet connection
- Verify `databaseURL` in `firebaseConfig.js` matches your Firebase project
- Check Firebase Console for service status

## Viewing Data in Firebase Console

1. Go to Firebase Console → Realtime Database
2. Click on **Data** tab
3. You should see a `problems` node
4. Click on it to see all saved problems
5. Data updates in real-time as new problems are posted

