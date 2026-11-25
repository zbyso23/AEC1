CXX ?= g++
CXXFLAGS ?= -std=c++20 -O3 -pthread
union: union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) union.cpp -o union
clean:
	rm -f union time_machine celeron sleeping
time_machine: time_machine.cpp union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) time_machine.cpp -o time_machine

celeron: celeron.cpp time_machine.cpp union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) celeron.cpp -o celeron

sleeping: sleeping.cpp celeron.cpp time_machine.cpp union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) sleeping.cpp -o sleeping

moving: moving.cpp sleeping.cpp celeron.cpp aec_byte.hpp
	$(CXX) $(CXXFLAGS) moving.cpp -o moving
moving_fast: moving.cpp sleeping.cpp celeron.cpp aec_byte.hpp
	$(CXX) $(CXXFLAGS) -DAEC_FAST_CANON moving.cpp -o moving_fast
entropy_probe: entropy_probe.cpp aec_byte.hpp
	$(CXX) $(CXXFLAGS) entropy_probe.cpp -o entropy_probe
entropy_probe_fast: entropy_probe.cpp aec_byte.hpp
	$(CXX) $(CXXFLAGS) -DAEC_FAST_CANON entropy_probe.cpp -o entropy_probe_fast
orchestra: orchestra.cpp moving.cpp sleeping.cpp celeron.cpp aec_byte.hpp
	$(CXX) $(CXXFLAGS) -ffp-contract=off orchestra.cpp -o orchestra
