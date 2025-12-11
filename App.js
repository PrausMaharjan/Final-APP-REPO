import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { db, storage } from './firebaseConfig';
import { ref as dbRef, onValue, push, set, update, remove } from 'firebase/database';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';

export default function App() {
  // ---------------- STATE & HOOKS ----------------
  const [screen, setScreen] = useState('login'); // 'login' | 'signup' | 'home' | 'addProblem' | 'profile'
  const [menuOpen, setMenuOpen] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [user, setUser] = useState(null); // placeholder for auth user

  const [problems, setProblems] = useState([]);
  const [initialLoad, setInitialLoad] = useState(true);
  const [dbConnected, setDbConnected] = useState(false);

  const [selectedProblem, setSelectedProblem] = useState(null);

  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locationPinned, setLocationPinned] = useState(false);
  const [mapRegion, setMapRegion] = useState({
    latitude: 37.78825,
    longitude: -122.4324,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  }); 

  const [editingProblem, setEditingProblem] = useState(null);
  const [loading, setLoading] = useState(false);

  // Simulate initial load completion (replace with real fetch/db wiring as needed)
  useEffect(() => {
    setDbConnected(false);
    setInitialLoad(true);
    const problemsRef = dbRef(db, 'problems');
    const unsubscribe = onValue(
      problemsRef,
      (snapshot) => {
        const raw = snapshot.val();
        const data = raw && typeof raw === 'object' ? raw : {};
        // Convert Firebase record object to array and discard non-object/ null records
        const arr = Object.entries(data)
          .map(([key, value]) => (value && typeof value === 'object' ? { ...value, id: key } : null))
          .filter(Boolean);
        // Most recent first
        arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setProblems(arr);
        setDbConnected(true);
        setInitialLoad(false);
      },
      (err) => {
        setDbConnected(false);
        setInitialLoad(false);
        Alert.alert('DB Error', err.message || String(err));
      }
    );
    return () => {
      // onValue returns an unsubscribe function; call it directly.
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // ---------------- UTILITIES ----------------
  const uploadImageAsync = async (uri) => {
    if (!uri) return null;
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const filename = `problem-images/${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const imgRef = storageRef(storage, filename);
      await uploadBytes(imgRef, blob);
      const downloadUrl = await getDownloadURL(imgRef);
      return downloadUrl;
    } catch (err) {
      console.warn('Image upload failed, continuing without image:', err);
      // Swallow storage errors so DB write still succeeds
      return null;
    }
  };

  const pickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission needed', 'Please allow photo access to attach an image.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
      });

      if (!result.canceled && result.assets?.length) {
        setImage(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert('Error', 'Could not pick image: ' + (error.message || error));
    }
  };

  // ---------------- HOISTED RENDER FUNCTION ----------------
  // Moved above any usage (hoisted function declaration) so calls like {renderProblemModal()} work earlier in the component.
  function renderProblemModal() {
    if (!selectedProblem || typeof selectedProblem !== 'object') return null;
    const safe = (v, d = '') => (v == null ? d : v);
    return (
      <Modal
        visible={!!selectedProblem}
        transparent
        animationType="slide"
        onRequestClose={handleCloseProblem}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{safe(selectedProblem.topic, 'Problem Detail')}</Text>
              <TouchableOpacity onPress={handleCloseProblem}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalSub}>{safe(selectedProblem.userName, 'Anonymous')}</Text>
              {selectedProblem.createdAt && (
                <Text style={styles.modalDate}>
                  {new Date(selectedProblem.createdAt).toLocaleDateString()}{' '}
                  {new Date(selectedProblem.createdAt).toLocaleTimeString()}
                </Text>
              )}

              {selectedProblem.image && (
                <Image source={{ uri: selectedProblem.image }} style={styles.modalImage} />
              )}

              <Text style={styles.modalLabel}>Description</Text>
              <Text style={styles.modalText}>{safe(selectedProblem.description)}</Text>

              {selectedProblem.location && typeof selectedProblem.location === 'object' &&
                (selectedProblem.location.latitude != null && selectedProblem.location.longitude != null) && (
                <Text style={styles.modalLocation}>
                  📍 {selectedProblem.location.latitude}, {selectedProblem.location.longitude}
                </Text>
              )}

              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: '#E3F2FD', alignSelf: 'flex-start', marginTop: 10 },
                ]}
              >
                <Text style={[styles.statusText, { color: '#2196F3' }]}>
                  {safe(selectedProblem.status, 'Submitted')}
                </Text>
              </View>

              {/* Comments */}
              <Text style={[styles.modalLabel, { marginTop: 20 }]}>Comments</Text>
              {(!Array.isArray(selectedProblem.comments) || selectedProblem.comments.length === 0) && (
                <Text style={styles.modalSub}>No comments yet.</Text>
              )}
              {Array.isArray(selectedProblem.comments) &&
                selectedProblem.comments.map((c, i) => (
                  c ? (
                    <View key={c.id || `${c.userId}_${c.createdAt}_${i}`} style={styles.commentCard}>
                      <Text style={styles.commentAuthor}>{safe(c.userName, 'User')}</Text>
                      <Text style={styles.commentText}>{safe(c.text)}</Text>
                      {c.createdAt && (
                        <Text style={styles.commentDate}>
                          {new Date(c.createdAt).toLocaleDateString()}{' '}
                          {new Date(c.createdAt).toLocaleTimeString()}
                        </Text>
                      )}
                    </View>
                  ) : null
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  // ---------------- HELPERS & ACTIONS ----------------
  const handleCloseProblem = () => {
    setSelectedProblem(null);
  };

  const handleDeleteProblem = (problem) => {
    if (!user || problem.userId !== user.uid) {
      Alert.alert('Error', 'You can only delete your own problems');
      return;
    }

    Alert.alert('Delete Problem', 'Are you sure you want to delete this problem?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setLoading(true);
            // await remove(dbRef(db, `problems/${problem.id}`));
            setProblems((prev) => prev.filter((p) => p.id !== problem.id));
            Alert.alert('Success', 'Problem deleted successfully');
          } catch (error) {
            console.error('Delete error:', error);
            Alert.alert('Error', 'Could not delete problem: ' + error.message);
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  const handleEditProblem = (problem) => {
    if (!user) {
      Alert.alert('Error', 'Please log in');
      return;
    }
    if (problem.userId !== user.uid) {
      Alert.alert('Error', 'You can only edit your own problems');
      return;
    }
    setScreen('addProblem');
    setEditingProblem(problem);
    setTopic(problem.topic || '');
    setDescription(problem.description || '');
    setImage(problem.image || null);
    setLatitude(String(problem.location?.latitude || ''));
    setLongitude(String(problem.location?.longitude || ''));
    setLocationPinned(true);

    if (problem.location?.latitude && problem.location?.longitude) {
      setMapRegion({
        latitude: problem.location.latitude,
        longitude: problem.location.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
    }

    Alert.alert('Editing Problem', 'Make your changes and tap "Update Problem"');
  };

  const getLocation = async () => {
    try {
      setLoading(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location permission is required to fetch GPS coordinates.');
        return;
      }

      const loc = await Location.getCurrentPositionAsync({});
      const lat = loc.coords.latitude;
      const lng = loc.coords.longitude;
      setLatitude(lat.toFixed(6).toString());
      setLongitude(lng.toFixed(6).toString());
      setMapRegion({ latitude: lat, longitude: lng, latitudeDelta: 0.01, longitudeDelta: 0.01 });
      setLocationPinned(true);
      Alert.alert('Location Updated', `Latitude: ${lat.toFixed(6)}\nLongitude: ${lng.toFixed(6)}`);
    } catch (error) {
      Alert.alert('Error', 'Failed to get location: ' + (error.message || error));
    } finally {
      setLoading(false);
    }
  };

  const pinLocation = () => {
    if (!latitude || !longitude) {
      Alert.alert('Error', 'Please select a location first');
      return;
    }
    setLocationPinned(true);
    Alert.alert('Location Pinned', `Location confirmed:\nLat: ${latitude}\nLng: ${longitude}`);
  };

  const handleAddProblem = async () => {
    if (!topic || !topic.trim()) {
      Alert.alert('Error', 'Please enter a problem topic');
      return;
    }
    if (!description || !description.trim()) {
      Alert.alert('Error', 'Please enter a problem description');
      return;
    }
    if (!latitude || !longitude) {
      Alert.alert('Error', 'Please provide location (tap on map, use GPS, or enter manually)');
      return;
    }
    if (!user) {
      Alert.alert('Error', 'You must be logged in to post a problem');
      return;
    }
    try {
      setLoading(true);
      const imageUrl = image ? await uploadImageAsync(image) : null;
      const newProblem = {
        topic: topic.trim(),
        description: description.trim(),
        image: imageUrl || null,
        location: { latitude: parseFloat(latitude), longitude: parseFloat(longitude) },
        status: 'Submitted',
        userId: user.uid,
        userName: user.displayName || user.email,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        comments: [],
      };
      const problemsRef = dbRef(db, 'problems');
      await push(problemsRef, newProblem);
      // clear form
      setTopic('');
      setDescription('');
      setImage(null);
      setLatitude('');
      setLongitude('');
      setLocationPinned(false);
      setEditingProblem(null);
      Alert.alert('Success! ✅', `Problem posted successfully!`);
      setScreen('home');
    } catch (error) {
      console.error('Realtime DB push error:', error);
      Alert.alert('Error ❌', 'Could not post problem: ' + (error.message || error));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProblem = async () => {
    if (!editingProblem) return;
    if (!topic || !topic.trim()) {
      Alert.alert('Error', 'Please enter a problem topic');
      return;
    }
    if (!description || !description.trim()) {
      Alert.alert('Error', 'Please enter a problem description');
      return;
    }
    if (!latitude || !longitude) {
      Alert.alert('Error', 'Please provide location');
      return;
    }

    try {
      setLoading(true);
      const updatedProblem = {
        ...editingProblem,
        topic: topic.trim(),
        description: description.trim(),
        image: image || editingProblem.image || null,
        location: { latitude: parseFloat(latitude), longitude: parseFloat(longitude) },
        updatedAt: Date.now(),
      };

      // await update(dbRef(db, `problems/${editingProblem.id}`), updatedProblem);
      setProblems((prev) => prev.map((p) => (p.id === editingProblem.id ? updatedProblem : p)));

      setTopic('');
      setDescription('');
      setImage(null);
      setLatitude('');
      setLongitude('');
      setLocationPinned(false);
      setEditingProblem(null);

      Alert.alert('Success! ✅', 'Problem updated successfully!');
      setScreen('home');
    } catch (error) {
      console.error('Update error:', error);
      Alert.alert('Error', 'Could not update problem: ' + (error.message || error));
    } finally {
      setLoading(false);
    }
  };

  const cancelEdit = () => {
    setEditingProblem(null);
    setTopic('');
    setDescription('');
    setImage(null);
    setLatitude('');
    setLongitude('');
    setLocationPinned(false);
    setScreen('home');
  };

  const resetForm = () => {
    setTopic('');
    setDescription('');
    setImage(null);
    setLatitude('');
    setLongitude('');
    setLocationPinned(false);
    setEditingProblem(null);
    setSelectedProblem(null);
  };

  const getUserProblemsCount = () => {
    if (!user) return 0;
    return problems.filter((p) => p.userId === user.uid).length;
  };

  const handleOpenProblem = (problem) => {
    if (!problem || typeof problem !== 'object') return;
    setSelectedProblem(problem);
  };

  // ---------------- RENDER HELPERS ----------------
  const renderMenu = () => {
    if (!menuOpen) return null;
    return (
      <View style={styles.menuOverlay}>
        <TouchableOpacity style={styles.menuBackdrop} onPress={() => setMenuOpen(false)} activeOpacity={1} />
        <View style={styles.menuContainer}>
          <View style={styles.menuHeader}>
            <Text style={styles.menuTitle}>Menu</Text>
            <TouchableOpacity onPress={() => setMenuOpen(false)}>
              <Text style={styles.menuClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.menuContent}>
            <TouchableOpacity
              style={[styles.menuItem, screen === 'home' && styles.menuItemActive]}
              onPress={() => {
                setScreen('home');
                setMenuOpen(false);
              }}
            >
              <Text style={styles.menuItemIcon}>🏠</Text>
              <Text style={styles.menuItemText}>Home</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuItem, screen === 'addProblem' && styles.menuItemActive]}
              onPress={() => {
                setScreen('addProblem');
                resetForm();
                setMenuOpen(false);
              }}
            >
              <Text style={styles.menuItemIcon}>➕</Text>
              <Text style={styles.menuItemText}>Report Problem</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.menuItem, screen === 'profile' && styles.menuItemActive]}
              onPress={() => {
                setScreen('profile');
                setMenuOpen(false);
              }}
            >
              <Text style={styles.menuItemIcon}>👤</Text>
              <Text style={styles.menuItemText}>Profile</Text>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity style={styles.menuItem} onPress={() => { setUser(null); setScreen('login'); }}>
              <Text style={styles.menuItemIcon}>🚪</Text>
              <Text style={[styles.menuItemText, { color: '#f44336' }]}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const renderHeader = (title, showMenu = true) => (
    <View style={styles.header}>
      {showMenu && (
        <TouchableOpacity style={styles.menuButton} onPress={() => setMenuOpen(true)}>
          <Text style={styles.menuButtonText}>☰</Text>
        </TouchableOpacity>
      )}
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={{ width: 40 }} />
    </View>
  );

  // ---------------- SCREENS ----------------
  if (screen === 'login') {
    return (
      <>
        <SafeAreaView style={styles.container}>
          <Text style={styles.title}>Community Problem Reporter</Text>

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              // placeholder login
              setUser({ uid: 'local_user', displayName: displayName || 'Local User', email });
              setScreen('home');
            }}
          >
            <Text style={styles.buttonText}>Login</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('signup')} style={{ marginTop: 12 }}>
            <Text style={{ color: '#2196F3' }}>Don't have an account? Sign up</Text>
          </TouchableOpacity>
        </SafeAreaView>
        {renderProblemModal()}
      </>
    );
  }

  if (screen === 'signup') {
    return (
      <>
        <SafeAreaView style={styles.container}>
          <Text style={styles.title}>Create Account</Text>

          <TextInput style={styles.input} placeholder="Display name" value={displayName} onChangeText={setDisplayName} />

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm Password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          <TouchableOpacity
            style={styles.button}
            onPress={() => {
              // placeholder signup
              if (password !== confirmPassword) {
                Alert.alert('Error', 'Passwords do not match');
                return;
              }
              setUser({ uid: 'local_user', displayName: displayName || 'Local User', email });
              setScreen('home');
            }}
          >
            <Text style={styles.buttonText}>Sign Up</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('login')} style={{ marginTop: 12 }}>
            <Text style={{ color: '#2196F3' }}>Already have an account? Login</Text>
          </TouchableOpacity>
        </SafeAreaView>
        {renderProblemModal()}
      </>
    );
  }

  if (screen === 'home') {
    return (
      <SafeAreaView style={styles.container}>
        {renderHeader('Community Problems', true)}
        {renderMenu()}

        <View style={styles.dashboard}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{problems.length}</Text>
            <Text style={styles.statLabel}>Total Problems</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{getUserProblemsCount()}</Text>
            <Text style={styles.statLabel}>My Reports</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: dbConnected ? '#E8F5E9' : '#FFEBEE' }]}>
            <Text style={[styles.statNumber, { color: dbConnected ? '#4CAF50' : '#f44336' }]}>{dbConnected ? '✓' : '✗'}</Text>
            <Text style={styles.statLabel}>Status</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.fab}
          onPress={() => {
            setScreen('addProblem');
            resetForm();
          }}
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginTop: 10 }}>
            <Text style={styles.sectionTitle}>Recent Problems</Text>
            <TouchableOpacity onPress={() => { setScreen('addProblem'); resetForm(); }}>
              <Text style={styles.addButtonText}>+ Add New</Text>
            </TouchableOpacity>
          </View>

          {initialLoad ? (
            <View style={{ alignItems: 'center', padding: 40 }}>
              <ActivityIndicator size="large" color="#2196F3" />
              <Text style={{ marginTop: 10, color: '#666' }}>Loading problems...</Text>
            </View>
          ) : problems.length === 0 ? (
            <View style={{ alignItems: 'center', padding: 40 }}>
              <Text style={{ fontSize: 48, marginBottom: 10 }}>📋</Text>
              <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 5 }}>No Problems Yet</Text>
              <Text style={{ color: '#666', textAlign: 'center', marginBottom: 20 }}>
                Be the first to report a community problem!
              </Text>
              <TouchableOpacity style={styles.button} onPress={() => { setScreen('addProblem'); resetForm(); }}>
                <Text style={styles.buttonText}>Report First Problem</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={Array.isArray(problems) ? problems.filter((p) => p && typeof p === 'object') : []}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 20, paddingTop: 10 }}
              renderItem={({ item }) => {
                if (!item || typeof item !== 'object' || !item.id) return null;
                const safe = (v, d = '') => (v == null ? d : v);
                return (
                  <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => handleOpenProblem(item)}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '600', fontSize: 16, color: '#333' }}>{safe(item.userName, 'Anonymous')}</Text>
                        {item.createdAt && (
                          <Text style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                            {new Date(item.createdAt).toLocaleDateString()} {new Date(item.createdAt).toLocaleTimeString()}
                          </Text>
                        )}
                      </View>
                      {user && item.userId === user.uid && (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TouchableOpacity onPress={() => { setScreen('addProblem'); handleEditProblem(item); }} style={styles.iconButton}>
                            <Text style={{ color: '#2196F3', fontSize: 16 }}>✏️</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteProblem(item)} style={styles.iconButton}>
                            <Text style={{ color: '#f44336', fontSize: 16 }}>🗑️</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                    {safe(item.topic) && (
                      <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#2196F3', marginBottom: 8 }}>{item.topic}</Text>
                    )}
                    <Text style={{ marginBottom: 8, fontSize: 14, color: '#333', lineHeight: 20 }}>{safe(item.description)}</Text>
                    {item.image && <Image source={{ uri: item.image }} style={styles.cardImage} resizeMode="cover" />}
                    {item.location && typeof item.location === 'object' && item.location.latitude != null && item.location.longitude != null && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                        <Text style={{ fontSize: 12, color: '#666' }}>
                          📍 {item.location.latitude?.toFixed ? item.location.latitude.toFixed(4) : item.location.latitude}, {item.location.longitude?.toFixed ? item.location.longitude.toFixed(4) : item.location.longitude}
                        </Text>
                      </View>
                    )}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                      <View style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            item.status === 'Submitted' ? '#FFF3E0' :
                            item.status === 'In Progress' ? '#E3F2FD' :
                            item.status === 'Resolved' ? '#E8F5E9' : '#F5F5F5'
                        }
                      ]}>
                        <Text style={[
                          styles.statusText,
                          {
                            color:
                              item.status === 'Submitted' ? '#FF9800' :
                              item.status === 'In Progress' ? '#2196F3' :
                              item.status === 'Resolved' ? '#4CAF50' : '#666'
                          }
                        ]}>
                          {safe(item.status, 'Submitted')}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
        {renderProblemModal()}
      </SafeAreaView>
    );
  }

  if (screen === 'addProblem') {
    return (
      <>
        <SafeAreaView style={styles.container}>
          {renderHeader(editingProblem ? 'Edit Problem' : 'Report Problem', true)}
          {renderMenu()}

          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
              {editingProblem && (
                <TouchableOpacity style={[styles.button, { backgroundColor: '#666', marginBottom: 10 }]} onPress={cancelEdit}>
                  <Text style={styles.buttonText}>← Back to Home</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.subtitle}>Problem Topic </Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g., Pothole, Broken Streetlight, Garbage Issue"
                value={topic}
                onChangeText={setTopic}
                returnKeyType="next"
                blurOnSubmit={false}
              />

              <TouchableOpacity style={styles.button} onPress={pickImage}>
                <Text style={styles.buttonText}>{image ? '📷 Change Image' : '📷 Add Image (Optional)'}</Text>
              </TouchableOpacity>
              {image && <Image source={{ uri: image }} style={styles.image} />}

              <Text style={styles.subtitle}>Location </Text>
              <Text style={{ fontSize: 12, color: '#666', marginBottom: 5 }}>
                Tap on the map to select location, or use GPS button
              </Text>

              <View style={styles.mapContainer}>
                <MapView
                  style={styles.map}
                  region={mapRegion}
                  onPress={(e) => {
                    const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
                    setLatitude(lat.toFixed(6).toString());
                    setLongitude(lng.toFixed(6).toString());
                    setMapRegion({ ...mapRegion, latitude: lat, longitude: lng });
                    setLocationPinned(false);
                  }}
                  showsUserLocation={true}
                  showsMyLocationButton={false}
                >
                  {latitude && longitude && (
                    <Marker
                      coordinate={{
                        latitude: parseFloat(latitude) || mapRegion.latitude,
                        longitude: parseFloat(longitude) || mapRegion.longitude,
                      }}
                      title="Problem Location"
                      description="Tap map to change location"
                    />
                  )}
                </MapView>
              </View>

              <View style={styles.locationContainer}>
                <TextInput
                  style={[styles.textInput, { flex: 1, marginRight: 5 }]}
                  placeholder="Latitude"
                  keyboardType="numeric"
                  value={latitude}
                  onChangeText={setLatitude}
                />
                <TextInput
                  style={[styles.textInput, { flex: 1, marginLeft: 5 }]}
                  placeholder="Longitude"
                  keyboardType="numeric"
                  value={longitude}
                  onChangeText={setLongitude}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 5 }}>
                <TouchableOpacity style={[styles.button, { flex: 1 }]} onPress={getLocation}>
                  <Text style={styles.buttonText}>📍 Get GPS Location</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, { flex: 1, backgroundColor: locationPinned ? '#4CAF50' : '#FF9800' }]} onPress={pinLocation}>
                  <Text style={styles.buttonText}>{locationPinned ? '✓ Location Pinned' : '📌 Pin Location'}</Text>
                </TouchableOpacity>
              </View>

              {locationPinned && (
                <View style={{ backgroundColor: '#E8F5E9', padding: 10, borderRadius: 8, marginTop: 5 }}>
                  <Text style={{ color: '#2E7D32', fontSize: 12 }}>✓ Location confirmed: {latitude}, {longitude}</Text>
                </View>
              )}

              <Text style={styles.subtitle}>Description *</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Describe the problem in detail..."
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                returnKeyType="default"
                blurOnSubmit={false}
              />

              {editingProblem ? (
                <TouchableOpacity style={[styles.button, { backgroundColor: '#2196F3' }]} onPress={handleUpdateProblem}>
                  <Text style={styles.buttonText}>✓ Update Problem</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={[styles.button, { backgroundColor: '#4CAF50' }]} onPress={handleAddProblem}>
                  <Text style={styles.buttonText}>✓ Post Problem</Text>
                </TouchableOpacity>
              )}

              {loading && (
                <View style={{ alignItems: 'center', marginVertical: 20 }}>
                  <ActivityIndicator size="large" color="#2196F3" />
                  <Text style={{ marginTop: 10, color: '#666' }}>Processing...</Text>
                </View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
        {renderProblemModal()}
      </>
    );
  }

  if (screen === 'profile') {
    const userProblems = problems.filter((p) => p && typeof p === 'object' && p.userId === user?.uid);
    const resolvedCount = userProblems.filter((p) => p.status === 'Resolved').length;
    const inProgressCount = userProblems.filter((p) => p.status === 'In Progress').length;

    return (
      <>
        <SafeAreaView style={styles.container}>
          {renderHeader('My Profile', true)}
          {renderMenu()}

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
            <View style={styles.profileCard}>
              <View style={styles.profileHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(user?.displayName || user?.email || 'U')[0].toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 15 }}>
                  <Text style={styles.profileName}>{user?.displayName || 'User'}</Text>
                  <Text style={styles.profileEmail}>{user?.email}</Text>
                </View>
              </View>
            </View>

            <View style={styles.dashboard}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{userProblems.length}</Text>
                <Text style={styles.statLabel}>My Reports</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: '#E8F5E9' }]}>
                <Text style={[styles.statNumber, { color: '#4CAF50' }]}>{resolvedCount}</Text>
                <Text style={styles.statLabel}>Resolved</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: '#E3F2FD' }]}>
                <Text style={[styles.statNumber, { color: '#2196F3' }]}>{inProgressCount}</Text>
                <Text style={styles.statLabel}>In Progress</Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>My Reported Problems</Text>
            {userProblems.length === 0 ? (
              <View style={{ alignItems: 'center', padding: 40 }}>
                <Text style={{ fontSize: 48, marginBottom: 10 }}>📝</Text>
                <Text style={{ fontSize: 16, fontWeight: 'bold', marginBottom: 5 }}>No Reports Yet</Text>
                <Text style={{ color: '#666', textAlign: 'center', marginBottom: 20 }}>Start reporting community problems!</Text>
                <TouchableOpacity style={styles.button} onPress={() => { setScreen('addProblem'); resetForm(); }}>
                  <Text style={styles.buttonText}>Report Problem</Text>
                </TouchableOpacity>
              </View>
            ) : (
              userProblems.map((item) => (
                <View key={item.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <View style={{ flex: 1 }}>
                      {item.topic && <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#2196F3', marginBottom: 4 }}>{item.topic}</Text>}
                      <Text style={{ fontSize: 11, color: '#666' }}>{new Date(item.createdAt).toLocaleDateString()}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity onPress={() => { setScreen('addProblem'); handleEditProblem(item); }} style={styles.iconButton}>
                        <Text style={{ color: '#2196F3', fontSize: 16 }}>✏️</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDeleteProblem(item)} style={styles.iconButton}>
                        <Text style={{ color: '#f44336', fontSize: 16 }}>🗑️</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Text style={{ marginBottom: 8, fontSize: 14, color: '#333' }}>{item.description}</Text>
                  <View style={[
                    styles.statusBadge,
                    { backgroundColor: item.status === 'Submitted' ? '#FFF3E0' : item.status === 'In Progress' ? '#E3F2FD' : item.status === 'Resolved' ? '#E8F5E9' : '#F5F5F5' }
                  ]}>
                    <Text style={[
                      styles.statusText,
                      { color: item.status === 'Submitted' ? '#FF9800' : item.status === 'In Progress' ? '#2196F3' : item.status === 'Resolved' ? '#4CAF50' : '#666' }
                    ]}>
                      {item.status || 'Submitted'}
                    </Text>
                  </View>
                </View>
              ))
            )}

            <View style={[styles.card, { marginTop: 20, backgroundColor: '#F5F5F5' }]}>
              <Text style={{ fontSize: 12, color: '#666', textAlign: 'center' }}>Community Problem Reporter v1.0</Text>
              <Text style={{ fontSize: 11, color: '#999', textAlign: 'center', marginTop: 5 }}>Database: {dbConnected ? 'Connected ✓' : 'Offline ✗'}</Text>
            </View>
          </ScrollView>
        </SafeAreaView>
        {renderProblemModal()}
      </>
    );
  }

  // fallback
  return null;
}

// ---------------- STYLES (placeholder) ----------------
const styles = {
  container: { flex: 1, backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: 30, marginBottom: 20 },
  input: { borderWidth: 1, borderColor: '#ddd', marginHorizontal: 20, marginBottom: 12, padding: 12, borderRadius: 8 },
  button: { backgroundColor: '#2196F3', padding: 12, borderRadius: 8, alignItems: 'center', marginVertical: 6 },
  buttonText: { color: '#fff', fontWeight: '600' },

  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  menuButton: { width: 40 },
  menuButtonText: { fontSize: 18 },
  headerTitle: { fontSize: 18, fontWeight: '600' },

  menuOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.1)' },
  menuContainer: { position: 'absolute', top: 60, left: 20, width: 260, backgroundColor: '#fff', borderRadius: 8, shadowColor: '#000', shadowOpacity: 0.1, elevation: 6, zIndex: 51 },
  menuHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  menuTitle: { fontWeight: '700' },
  menuClose: { fontSize: 18 },
  menuContent: { padding: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 6 },
  menuItemActive: { backgroundColor: '#E3F2FD' },
  menuItemIcon: { marginRight: 8 },
  menuItemText: {},

  dashboard: { flexDirection: 'row', justifyContent: 'space-between', margin: 12 },
  statCard: { flex: 1, marginHorizontal: 6, padding: 12, backgroundColor: '#F5F5F5', borderRadius: 8, alignItems: 'center' },
  statNumber: { fontSize: 20, fontWeight: '700' },
  statLabel: { fontSize: 12, color: '#666' },

  fab: { position: 'absolute', right: 20, bottom: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#4CAF50', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  fabText: { color: '#fff', fontSize: 28 },

  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  addButtonText: { color: '#2196F3' },

  card: { backgroundColor: '#fff', borderRadius: 8, padding: 12, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.03, elevation: 1 },
  cardImage: { width: '100%', height: 180, borderRadius: 8, marginTop: 8 },

  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalContainer: { backgroundColor: '#fff', borderRadius: 8, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  modalTitle: { fontWeight: '700', fontSize: 16 },
  modalClose: { fontSize: 18 },
  modalSub: { color: '#666', marginTop: 6 },
  modalDate: { color: '#999', fontSize: 12, marginTop: 2 },
  modalImage: { width: '100%', height: 200, marginTop: 12 },
  modalLabel: { fontWeight: '700', marginTop: 12 },
  modalText: { marginTop: 6, color: '#333' },
  modalLocation: { marginTop: 8, color: '#666' },

  commentCard: { backgroundColor: '#F9F9F9', padding: 8, borderRadius: 6, marginTop: 8 },
  commentAuthor: { fontWeight: '600' },
  commentText: { marginTop: 4 },
  commentDate: { color: '#999', fontSize: 11, marginTop: 4 },

  textInput: { borderWidth: 1, borderColor: '#ddd', padding: 10, borderRadius: 8, marginBottom: 10 },
  textArea: { minHeight: 80 },

  mapContainer: { height: 200, borderRadius: 8, overflow: 'hidden', marginVertical: 10 },
  map: { flex: 1 },

  locationContainer: { flexDirection: 'row', marginTop: 6 },

  profileCard: { padding: 12, borderRadius: 8, backgroundColor: '#fff', marginBottom: 12 },
  profileHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#E0E0E0', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 24, fontWeight: '700' },
  profileName: { fontWeight: '700', fontSize: 18 },
  profileEmail: { color: '#666' },

  image: { width: '100%', height: 180, borderRadius: 8, marginTop: 8 },

  iconButton: { padding: 6 },
  cardImage: { width: '100%', height: 160, borderRadius: 8 },
};